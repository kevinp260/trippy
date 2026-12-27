"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import { ApiError, appRequest } from "../../lib/api/client";
import { clearOfflineData } from "../../lib/offline";
import { expectAnswer, forgetAnswers } from "../../lib/recent-answers";
import { unregisterThisBrowser } from "../../lib/push";
import type { LegalState, User } from "../../types";

type RegisterPayload = {
  username: string;
  email: string;
  password: string;
  /** The tick on the form. The backend refuses the request without it. */
  accept_terms: boolean;
};

type LoginPayload = {
  login: string;
  password: string;
};

type AuthState = {
  user: User | null;
  verificationRequired: boolean;
  verificationEmail: string | null;
  ready: boolean;
  hasSession: boolean;
  /**
   * A session that existed and then stopped being accepted, as opposed to never
   * having signed in. Lets the landing explain what happened instead of leaving
   * the reader at a login form they did not ask for.
   */
  sessionExpired: boolean;
};

type RegisterResult = {
  detail: string;
  autoLoggedIn: boolean;
  requiresVerification: boolean;
};

type AuthContextValue = {
  user: User | null;
  verificationRequired: boolean;
  verificationEmail: string | null;
  ready: boolean;
  isAuthenticated: boolean;
  sessionExpired: boolean;
  login: (payload: LoginPayload) => Promise<void>;
  register: (payload: RegisterPayload) => Promise<RegisterResult>;
  requestPasswordReset: (email: string) => Promise<string>;
  confirmPasswordReset: (payload: PasswordResetConfirmPayload) => Promise<void>;
  logout: () => Promise<void>;
  updateProfile: (payload: ProfileUpdatePayload) => Promise<User>;
  changePassword: (payload: PasswordChangePayload) => Promise<void>;
  authorizedRequest: <T>(path: string, options?: RequestInit) => Promise<T>;
  refreshProfile: () => Promise<void>;
  resendVerificationEmail: (login?: string) => Promise<string>;
  acceptLegalDocuments: (documents: LegalState["outstanding"][number]["document"][]) => Promise<void>;
};

type ProfileUpdatePayload = {
  first_name?: string;
  last_name?: string;
  username?: string;
};

type PasswordChangePayload = {
  current_password: string;
  new_password: string;
  // Sign out every other session and remove the push devices behind them.
  sign_out_everywhere: boolean;
  // This browser's push endpoint, kept when signing out elsewhere.
  keep_device?: string | null;
};

type PasswordResetConfirmPayload = {
  key: string;
  new_password: string;
};

const AuthContext = createContext<AuthContextValue | null>(null);

type LoginResponse = {
  user: User;
};

type RegisterResponse = RegisterResult & {
  user?: User | null;
};

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authState, setAuthState] = useState<AuthState>({
    user: null,
    verificationRequired: false,
    verificationEmail: null,
    ready: false,
    hasSession: false,
    sessionExpired: false,
  });

  const applySignedInState = useCallback((user: User | null) => {
    setAuthState({
      user,
      verificationRequired: false,
      verificationEmail: null,
      ready: true,
      hasSession: true,
      sessionExpired: false,
    });
  }, []);

  const applySignedOutState = useCallback((expired = false) => {
    forgetAnswers();
    setAuthState({
      user: null,
      verificationRequired: false,
      verificationEmail: null,
      ready: true,
      hasSession: false,
      sessionExpired: expired,
    });
  }, []);

  const applyVerificationRequiredState = useCallback((email?: string | null) => {
    setAuthState((current) => ({
      user: current.user,
      verificationRequired: true,
      verificationEmail: email ?? current.user?.email ?? current.verificationEmail,
      ready: true,
      hasSession: true,
      sessionExpired: false,
    }));
  }, []);

  const refreshProfile = useCallback(async () => {
    try {
      const user = await appRequest<User>("/api/auth/me");
      applySignedInState(user);
    } catch (error) {
      if (error instanceof ApiError && error.code === "email_verification_required") {
        applyVerificationRequiredState(error.email);
        return;
      }
      if (error instanceof ApiError && error.status === 401) {
        // No session, so no trip copies from one either.
        void clearOfflineData();
        applySignedOutState();
      } else {
        // A provider or network failure is not proof that the refresh session
        // ended. Keep protected routing active and let subsequent API calls retry.
        setAuthState((current) => ({ ...current, ready: true, hasSession: true }));
      }
      throw error;
    }
  }, [applySignedInState, applySignedOutState, applyVerificationRequiredState]);

  useEffect(() => {
    void refreshProfile().catch(() => {
      // Unauthenticated state is already applied in refreshProfile.
    });
  }, [refreshProfile]);

  const login = useCallback(async (payload: LoginPayload) => {
    const response = await appRequest<LoginResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    // Whatever an earlier session left on this device is not this one's.
    await clearOfflineData();
    applySignedInState(response.user);
  }, [applySignedInState]);

  const requestPasswordReset = useCallback(async (email: string) => {
    const response = await appRequest<{ detail: string }>("/api/auth/password-reset", {
      method: "POST",
      body: JSON.stringify({ email }),
    });
    return response.detail;
  }, []);

  // Deliberately does not sign the reader in: the backend revokes every token
  // issued before the change, so they log in with the new password.
  const confirmPasswordReset = useCallback(async (payload: PasswordResetConfirmPayload) => {
    await appRequest("/api/auth/password-reset-confirm", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }, []);

  const register = useCallback(async (payload: RegisterPayload) => {
    const response = await appRequest<RegisterResponse>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    });

    if (response.autoLoggedIn && response.user) {
      applySignedInState(response.user);
    }

    return {
      detail: response.detail,
      autoLoggedIn: response.autoLoggedIn,
      requiresVerification: response.requiresVerification,
    };
  }, [applySignedInState]);

  const logout = useCallback(async () => {
    try {
      // While still signed in, so the server knows whose device it is: a
      // browser that has signed out must not keep receiving trip reminders.
      await unregisterThisBrowser().catch(() => undefined);
      await appRequest("/api/auth/logout", {
        method: "POST",
      });
    } finally {
      // Signing out takes the trips kept for offline use with it, even when
      // the request above failed: the reader asked to leave this device.
      await clearOfflineData();
      applySignedOutState();
    }
  }, [applySignedOutState]);

  const updateProfile = useCallback(async (payload: ProfileUpdatePayload) => {
    const user = await appRequest<User>("/api/auth/me", {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    // Feed the response straight back so the shell's name and initials update
    // without a second round trip.
    applySignedInState(user);
    return user;
  }, [applySignedInState]);

  // The route re-authenticates after the change, so it needs the identifier
  // to sign back in with.
  const currentUsername = authState.user?.username;
  const changePassword = useCallback(async (payload: PasswordChangePayload) => {
    await appRequest("/api/auth/password", {
      method: "POST",
      body: JSON.stringify({ ...payload, login: currentUsername }),
    });
  }, [currentUsername]);

  const resendVerificationEmail = useCallback(async (login?: string) => {
    const response = await appRequest<{ detail: string }>("/api/auth/resend-verification", {
      method: "POST",
      body: JSON.stringify(login ? { login } : {}),
    });
    return response.detail;
  }, []);

  // Records the agreement and nothing else. What happens next is the caller's
  // to decide, because the two callers need different things: lifting a block
  // has to reload (see `LegalGate`), while dismissing a notice must not.
  const acceptLegalDocuments = useCallback(
    async (documents: LegalState["outstanding"][number]["document"][]) => {
      await appRequest("/api/proxy/auth/account/legal", {
        method: "POST",
        body: JSON.stringify({ documents }),
      });
    },
    [],
  );

  const authorizedRequest = useCallback(async <T,>(path: string, options: RequestInit = {}) => {
    const reading = (options.method ?? "GET") === "GET";
    const remember = expectAnswer(path);
    try {
      const answer = await appRequest<T>(`/api/proxy${path}`, options);
      if (reading) remember(answer);
      return answer;
    } catch (error) {
      if (error instanceof ApiError && error.code === "email_verification_required") {
        applyVerificationRequiredState(error.email);
      }
      if (error instanceof ApiError && error.status === 401) {
        // Mid-session, so this is an expiry rather than never having signed in.
        void clearOfflineData();
        applySignedOutState(true);
      }
      throw error;
    } finally {
      // Also when it failed: a change can have arrived although its answer did not.
      if (!reading) forgetAnswers();
    }
  }, [applySignedOutState, applyVerificationRequiredState]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: authState.user,
      verificationRequired: authState.verificationRequired,
      verificationEmail: authState.verificationEmail,
      ready: authState.ready,
      isAuthenticated: authState.hasSession,
      sessionExpired: authState.sessionExpired,
      login,
      register,
      requestPasswordReset,
      confirmPasswordReset,
      logout,
      updateProfile,
      changePassword,
      authorizedRequest,
      refreshProfile,
      resendVerificationEmail,
      acceptLegalDocuments,
    }),
    [
      authState,
      acceptLegalDocuments,
      authorizedRequest,
      changePassword,
      confirmPasswordReset,
      login,
      logout,
      requestPasswordReset,
      refreshProfile,
      register,
      resendVerificationEmail,
      updateProfile,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider.");
  }

  return context;
}
