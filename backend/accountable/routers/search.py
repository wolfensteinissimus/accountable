from fastapi import APIRouter

from .. import search as finder
from ..auth import CurrentPerson
from ..db import Conn

router = APIRouter(tags=["search"])


@router.get("/search")
def search(conn: Conn, me: CurrentPerson, q: str = "") -> dict:
    """Organizations, contacts and deals whose name contains `q` (R90–R93, search.md §4)."""
    return finder.search(conn, q)
