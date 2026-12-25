import os

bind = "0.0.0.0:8000"

# Threads, not more processes: a request that sends a video or waits for object
# storage spends its time waiting, and a thread costs almost no memory. With
# one request per process, three downloads stopped the whole app
# (docs/decisions/0039-media-never-holds-the-app.md).
worker_class = "gthread"
workers = int(os.getenv("GUNICORN_WORKERS", "3"))
threads = int(os.getenv("GUNICORN_THREADS", "8"))

timeout = 60
# Longer than the 4 seconds the Next.js proxy keeps an idle connection, so the
# proxy never picks one that is being closed at this end.
keepalive = 15

accesslog = "-"
errorlog = "-"
loglevel = "info"
