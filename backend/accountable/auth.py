"""Who is making a request: the Supabase token on it, checked here (spec sign-in.md §4, R82, R83).

Every route under /api takes `me: CurrentPerson`. The person comes only from a valid token:
nothing in the address, the body or any other header can say who someone is.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Annotated, Any

import jwt
from fastapi import Depends, HTTPException, Request
from jwt import PyJWKClient

from . import config, people
from .db import Conn

ALGORITHMS = ["ES256", "RS256"]
AUDIENCE = "authenticated"
# The keys are kept for the process; only a token naming a key that isn't there fetches them again,
# at most once a minute. PyJWKClient's default cooldown is 30 s, so it's set here.
KEEP_KEYS_FOR = 365 * 24 * 3600.0
REFETCH_COOLDOWN = 60.0
FETCH_TIMEOUT = 10.0


@dataclass(frozen=True)
class Person:
    """The person signed in: their id in Supabase Auth and their email, both from the token."""

    id: str
    email: str


_keys: PyJWKClient | None = None


def jwks_url() -> str:
    return f"{config.supabase_url()}/auth/v1/.well-known/jwks.json"


def issuer() -> str:
    return f"{config.supabase_url()}/auth/v1"


def keys() -> PyJWKClient:
    """The project's public keys, made on first use and kept for the process."""
    global _keys
    if _keys is None:
        _keys = PyJWKClient(
            jwks_url(), lifespan=KEEP_KEYS_FOR, cooldown_duration=REFETCH_COOLDOWN, timeout=FETCH_TIMEOUT
        )
    return _keys


def use_keys(source: PyJWKClient | None) -> None:
    """Replace where the keys come from (the tests give an in-memory one); None goes back to Supabase."""
    global _keys
    _keys = source


def _refuse() -> HTTPException:
    # One answer for every bad token: it says nothing about which check failed.
    return HTTPException(401, "Sign in to continue.", headers={"WWW-Authenticate": "Bearer"})


def _bearer(request: Request) -> str:
    scheme, _, token = request.headers.get("Authorization", "").partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        raise _refuse()
    return token.strip()


def _claims(token: str) -> dict[str, Any]:
    try:
        header = jwt.get_unverified_header(token)
    except jwt.PyJWTError:
        raise _refuse() from None
    # Checked before the keys are looked up, so a token signed with a shared secret never gets that far.
    if header.get("alg") not in ALGORITHMS or not isinstance(header.get("kid"), str):
        raise _refuse()
    try:
        key = keys().get_signing_key(header["kid"])
    except jwt.PyJWKClientConnectionError:
        # A network fault mustn't sign anyone out.
        raise HTTPException(503, "Couldn't check your sign-in just now. Try again in a minute.") from None
    except (jwt.PyJWKClientError, jwt.PyJWKSetError):
        raise _refuse() from None
    try:
        return jwt.decode(
            token,
            key,
            algorithms=ALGORITHMS,
            audience=AUDIENCE,
            issuer=issuer(),
            options={"require": ["exp", "iss", "aud", "sub", "email"]},
        )
    except jwt.PyJWTError:
        raise _refuse() from None


def person_from_token(token: str) -> Person:
    """The person a token names, or 401 (503 if the keys can't be fetched)."""
    claims = _claims(token)
    sub, email = claims.get("sub"), claims.get("email")
    if not isinstance(sub, str) or not sub or not isinstance(email, str) or "@" not in email:
        raise _refuse()
    return Person(id=sub, email=email)


def current_person(request: Request, conn: Conn) -> Person:
    """The person making the request, recorded in `people` in the request's own transaction."""
    person = person_from_token(_bearer(request))
    people.upsert(conn, person)
    return person


CurrentPerson = Annotated[Person, Depends(current_person)]
