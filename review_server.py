"""Entry point for the hosted team review: the synthetic-data prototype behind the shared-password gate.
Start with:  uvicorn review_server:app --host 0.0.0.0 --port $PORT"""
import os,secrets
os.environ.setdefault('AURAK_MANAGER_KEY',secrets.token_urlsafe(24))   # random per start; the demo needs no real manager key
import prototype
from review_gate import ReviewGate
app=ReviewGate(prototype.app)
