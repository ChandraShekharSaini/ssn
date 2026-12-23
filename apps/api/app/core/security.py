import hashlib
import secrets

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError

_hasher = PasswordHasher()  # Argon2id by default
# Verified against when the user doesn't exist, to keep login timing uniform.
_DUMMY_HASH = _hasher.hash("not-a-real-password")


# Hash a password securely using Argon2.
def hash_password(password: str) -> str:
    return _hasher.hash(password)


# Verify a password hash while using a dummy hash when no real account exists.
def verify_password(password_hash: str | None, password: str) -> bool:
    try:
        return _hasher.verify(password_hash or _DUMMY_HASH, password) and password_hash is not None
    except (VerificationError, InvalidHashError):
        return False


# Generate a cryptographically secure random session token.
def new_token() -> str:
    return secrets.token_urlsafe(32)


# Return a SHA-256 hash for securely storing a session token.
def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()
