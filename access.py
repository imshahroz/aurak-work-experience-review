"""Local manager session. Institutional SSO is still required for deployment."""
import hashlib
import os
import secrets
import time
from pathlib import Path
from fastapi import Header, HTTPException

BASE = Path(__file__).resolve().parent
key_file = BASE / 'data' / 'manager_access.key'
key_file.parent.mkdir(exist_ok=True)
if not key_file.exists():
    key_file.write_text(secrets.token_urlsafe(24), encoding='utf-8')
    key_file.chmod(0o600)
MANAGER_KEY = os.environ.get('AURAK_MANAGER_KEY') or key_file.read_text().strip()
SESSIONS = {}

def require_manager(authorization: str | None = Header(default=None)):
    token = (authorization or '').removeprefix('Bearer ')
    session = SESSIONS.get(token)
    if not session or session['expires'] < time.time():
        raise HTTPException(401, 'Sign in as ARISE Manager to make this decision')
    return session['name']

def login(name, key):
    if not secrets.compare_digest(hashlib.sha256(key.encode()).digest(), hashlib.sha256(MANAGER_KEY.encode()).digest()):
        raise HTTPException(401, 'Invalid manager access key')
    token = secrets.token_urlsafe(32)
    SESSIONS[token] = {'name': name, 'expires': time.time() + 3600}
    return {'token': token, 'name': name, 'role': 'ARISE Manager', 'expires_in': 3600}
