.PHONY: help \
	mobile-bundle mobile-apk mobile-preview-up mobile-preview-down \
	mobile-emulator-up mobile-emulator-up-headless mobile-emulator-down mobile-emulator-install mobile-emulator-shot mobile-emulator-logs \
	dev-up dev-down dev-build dev-rebuild dev-logs dev-ps dev-restart dev-migrate dev-makemigrations dev-test dev-backend-shell dev-frontend-shell dev-db-shell dev-collectstatic \
	staging-up staging-down staging-build staging-rebuild staging-logs staging-ps staging-restart staging-migrate staging-test staging-backend-shell staging-frontend-shell staging-db-shell staging-collectstatic \
	prod-up prod-down prod-build prod-rebuild prod-logs prod-ps prod-restart prod-migrate prod-test prod-backend-shell prod-frontend-shell prod-db-shell prod-collectstatic

COMPOSE_DEV = docker compose --env-file ./.env.dev -f ./compose.dev.yml
COMPOSE_STAGING = docker compose --env-file ./.env.staging -f ./compose.staging.yml
COMPOSE_PROD = docker compose --env-file ./.env.prod -f ./compose.prod.yml

help: ## Show available commands
	@awk 'BEGIN {FS = ":.*## "; printf "\nUsage:\n  make <target>\n\nTargets:\n"} /^[a-zA-Z0-9_.-]+:.*## / {printf "  %-24s %s\n", $$1, $$2}' $(MAKEFILE_LIST)

# Development
dev-up: ## Start the development stack
	$(COMPOSE_DEV) up -d

dev-down: ## Stop the development stack
	$(COMPOSE_DEV) down

dev-build: ## Build development images
	$(COMPOSE_DEV) build

dev-rebuild: ## Rebuild and restart the development stack
	$(COMPOSE_DEV) up -d --build

dev-logs: ## Tail development logs
	$(COMPOSE_DEV) logs -f

dev-ps: ## Show development container status
	$(COMPOSE_DEV) ps

dev-restart: ## Restart development services
	$(COMPOSE_DEV) restart

dev-migrate: ## Apply Django migrations in development
	$(COMPOSE_DEV) exec backend python manage.py migrate

dev-makemigrations: ## Create Django migrations in development
	$(COMPOSE_DEV) exec backend python manage.py makemigrations

dev-test: ## Run backend tests in development
	$(COMPOSE_DEV) exec backend pytest

dev-backend-shell: ## Open a shell in the development backend container
	$(COMPOSE_DEV) exec backend sh

dev-frontend-shell: ## Open a shell in the development frontend container
	$(COMPOSE_DEV) exec frontend sh

dev-db-shell: ## Open a psql shell in the development database container
	$(COMPOSE_DEV) exec db psql -U $$POSTGRES_USER -d $$POSTGRES_DB

dev-collectstatic: ## Collect backend static files in development
	$(COMPOSE_DEV) exec backend python manage.py collectstatic --noinput

# Mobile (Android)
mobile-bundle: ## Build the mobile static web bundle into services/mobile/www
	./services/mobile/scripts/build-bundle.sh ./.env.dev

mobile-apk: ## Build the Android debug APK into services/mobile/dist
	docker build -f ./services/mobile/Dockerfile.android --target apk \
		--output type=local,dest=./services/mobile/dist ./services/mobile

mobile-preview-up: ## Serve the mobile bundle at http://localhost:3300 as the shell does
	$(COMPOSE_DEV) --profile mobile up -d mobile_preview

mobile-preview-down: ## Stop the mobile bundle preview
	$(COMPOSE_DEV) --profile mobile stop mobile_preview

mobile-emulator-up: ## Boot the Android emulator in a window (needs /dev/kvm and X)
	./services/mobile/scripts/emulator-up.sh

mobile-emulator-up-headless: ## Boot the Android emulator with no window
	EMULATOR_WINDOW=false EMULATOR_GPU=swiftshader_indirect ./services/mobile/scripts/emulator-up.sh

mobile-emulator-down: ## Stop the Android emulator
	docker rm -f trippy_emulator 2>/dev/null || true

mobile-emulator-install: ## Install the current APK onto the running emulator
	docker cp ./services/mobile/dist/trippy-debug.apk trippy_emulator:/tmp/trippy.apk
	@# Each image build signs with a fresh debug key, so an in-place update is
	@# refused; removing first is quicker than persisting a keystore.
	docker exec trippy_emulator adb uninstall app.trippy.mobile 2>/dev/null || true
	docker exec trippy_emulator adb install /tmp/trippy.apk
	docker exec trippy_emulator adb shell am start -n app.trippy.mobile/.MainActivity

mobile-emulator-shot: ## Screenshot the emulator to services/mobile/dist/screen.png
	@mkdir -p ./services/mobile/dist
	docker exec trippy_emulator adb exec-out screencap -p > ./services/mobile/dist/screen.png
	@echo "wrote services/mobile/dist/screen.png"

mobile-emulator-logs: ## Tail the app's WebView console from the emulator
	docker exec trippy_emulator adb logcat -v brief Capacitor:D Capacitor/Console:D '*:S'

# Staging
staging-up: ## Start the staging stack
	$(COMPOSE_STAGING) up -d

staging-down: ## Stop the staging stack
	$(COMPOSE_STAGING) down

staging-build: ## Build staging images
	$(COMPOSE_STAGING) build

staging-rebuild: ## Rebuild and restart the staging stack
	$(COMPOSE_STAGING) up -d --build

staging-logs: ## Tail staging logs
	$(COMPOSE_STAGING) logs -f

staging-ps: ## Show staging container status
	$(COMPOSE_STAGING) ps

staging-restart: ## Restart staging services
	$(COMPOSE_STAGING) restart

staging-migrate: ## Apply Django migrations in staging
	$(COMPOSE_STAGING) exec backend python manage.py migrate

staging-test: ## Run backend tests in staging
	$(COMPOSE_STAGING) exec backend pytest

staging-backend-shell: ## Open a shell in the staging backend container
	$(COMPOSE_STAGING) exec backend sh

staging-frontend-shell: ## Open a shell in the staging frontend container
	$(COMPOSE_STAGING) exec frontend sh

staging-db-shell: ## Open a psql shell in the staging database container
	$(COMPOSE_STAGING) exec db psql -U $$POSTGRES_USER -d $$POSTGRES_DB

staging-collectstatic: ## Collect backend static files in staging
	$(COMPOSE_STAGING) exec backend python manage.py collectstatic --noinput

# Production
prod-up: ## Start the production stack
	$(COMPOSE_PROD) up -d

prod-down: ## Stop the production stack
	$(COMPOSE_PROD) down

prod-build: ## Build production images
	$(COMPOSE_PROD) build

prod-rebuild: ## Rebuild and restart the production stack
	$(COMPOSE_PROD) up -d --build

prod-logs: ## Tail production logs
	$(COMPOSE_PROD) logs -f

prod-ps: ## Show production container status
	$(COMPOSE_PROD) ps

prod-restart: ## Restart production services
	$(COMPOSE_PROD) restart

prod-migrate: ## Apply Django migrations in production
	$(COMPOSE_PROD) exec backend python manage.py migrate

prod-test: ## Run backend tests in production
	$(COMPOSE_PROD) exec backend pytest

prod-backend-shell: ## Open a shell in the production backend container
	$(COMPOSE_PROD) exec backend sh

prod-frontend-shell: ## Open a shell in the production frontend container
	$(COMPOSE_PROD) exec frontend sh

prod-db-shell: ## Open a psql shell in the production database container
	$(COMPOSE_PROD) exec db psql -U $$POSTGRES_USER -d $$POSTGRES_DB

prod-collectstatic: ## Collect backend static files in production
	$(COMPOSE_PROD) exec backend python manage.py collectstatic --noinput
