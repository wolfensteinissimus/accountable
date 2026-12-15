"""Tokens for the tests, shaped like Supabase's and signed with an ES256 key made once per test run.

The backend is given the public half in memory (`MemoryKeys`), so no test fetches keys over HTTP.
The people match the end-to-end stand-in's (`e2e/auth-standin.ts`).
"""

from __future__ import annotations

import functools
import hashlib
import time
import uuid
from dataclasses import dataclass
from typing import Any

import jwt
from cryptography.hazmat.primitives.asymmetric import ec
from jwt import PyJWKClient
from jwt.algorithms import ECAlgorithm

from accountable import auth

# Never fetched: the keys come from MemoryKeys. Port 9 (discard) fails at once if anything tried.
SUPABASE_URL = "http://127.0.0.1:9"
ISSUER = f"{SUPABASE_URL}/auth/v1"
JWKS_URL = f"{ISSUER}/.well-known/jwks.json"

ALEX = "alex.rivera@example.com"
SAM = "sam.okafor@example.com"
_KNOWN_IDS = {
    ALEX: "6f1c2a3e-0000-4000-8000-00000000a1e7",
    SAM: "6f1c2a3e-0000-4000-8000-0000000005a3",
}


def person_id(email: str) -> str:
    """The person's id in Supabase Auth: the stand-in's for its people, a stable made-up one for anyone else."""
    return _KNOWN_IDS.get(email) or str(uuid.uuid5(uuid.NAMESPACE_URL, f"mailto:{email}"))


@dataclass(frozen=True)
class KeyPair:
    private: ec.EllipticCurvePrivateKey
    kid: str

    def jwk(self) -> dict[str, Any]:
        public = ECAlgorithm.to_jwk(self.private.public_key(), as_dict=True)
        return {**public, "kid": self.kid, "alg": "ES256", "use": "sig", "key_ops": ["verify"]}


def _key_pair() -> KeyPair:
    private = ec.generate_private_key(ec.SECP256R1())
    public = ECAlgorithm.to_jwk(private.public_key(), as_dict=True)
    kid = hashlib.sha256(f"{public['x']}.{public['y']}".encode()).hexdigest()[:16]
    return KeyPair(private, kid)


@functools.cache
def signing_key() -> KeyPair:
    """The key the backend trusts, made once per test run."""
    return _key_pair()


@functools.cache
def other_key() -> KeyPair:
    """A key the backend doesn't trust, with the trusted key's kid, so only the signature is wrong."""
    return KeyPair(_key_pair().private, signing_key().kid)


def jwks() -> dict[str, Any]:
    """The public half, as Supabase publishes it."""
    return {"keys": [signing_key().jwk()]}


def claims(email: str | None = ALEX, **changes: Any) -> dict[str, Any]:
    """Supabase's claims for a signed-in person, good for an hour; `changes` replace or add any."""
    now = int(time.time())
    base: dict[str, Any] = {
        "iss": ISSUER,
        "sub": person_id(email or "nobody@example.com"),
        "aud": "authenticated",
        "exp": now + 3600,
        "iat": now,
        "email": email,
        "phone": "",
        "role": "authenticated",
        "aal": "aal1",
        "session_id": str(uuid.uuid4()),
        "is_anonymous": False,
    }
    merged = {**base, **changes}
    return {k: v for k, v in merged.items() if v is not None}


def sign(payload: dict[str, Any], key: KeyPair | None = None, kid: str | None = None) -> str:
    key = key or signing_key()
    return jwt.encode(payload, key.private, algorithm="ES256", headers={"kid": kid or key.kid, "typ": "JWT"})


def valid(email: str = ALEX) -> str:
    return sign(claims(email))


def expired(email: str = ALEX) -> str:
    now = int(time.time())
    return sign(claims(email, iat=now - 7200, exp=now - 3600))


def wrong_key(email: str = ALEX) -> str:
    return sign(claims(email), other_key())


def unknown_kid(email: str = ALEX) -> str:
    """Signed by the trusted key but naming a key the backend hasn't seen, as after Supabase rotates keys."""
    return sign(claims(email), kid="not-a-known-key")


def wrong_issuer(email: str = ALEX) -> str:
    return sign(claims(email, iss="https://someone-else.supabase.co/auth/v1"))


def wrong_audience(email: str = ALEX) -> str:
    return sign(claims(email, aud="anon"))


def no_email() -> str:
    return sign(claims(None))


def hs256(email: str = ALEX) -> str:
    """Signed with a shared secret, as Supabase's old tokens were; only ES256 and RS256 are accepted."""
    secret = "a-shared-secret-of-at-least-32-bytes!"
    return jwt.encode(claims(email), secret, algorithm="HS256", headers={"kid": signing_key().kid})


def bad_tokens() -> dict[str, str]:
    """Every kind of token the backend must refuse, by name, for walking the routes."""
    return {
        "expired": expired(),
        "wrong key": wrong_key(),
        "wrong issuer": wrong_issuer(),
        "wrong audience": wrong_audience(),
        "no email": no_email(),
        "HS256": hs256(),
        "not a token": "not-a-token",
    }


def bearer(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


class MemoryKeys(PyJWKClient):
    """The backend's key source for the tests: the public half from memory, with fetches counted.

    Only the fetch is replaced, so PyJWKClient's own cache and refetch cooldown are what's tested.
    Set `failing` to make fetches fail as when Supabase can't be reached.
    """

    def __init__(self) -> None:
        super().__init__(JWKS_URL, lifespan=auth.KEEP_KEYS_FOR, cooldown_duration=auth.REFETCH_COOLDOWN)
        self.fetches = 0
        self.failing = False

    def fetch_data(self) -> Any:
        self.fetches += 1
        if self.failing:
            raise jwt.PyJWKClientConnectionError("Fail to fetch data from the url (test)")
        return jwks()
