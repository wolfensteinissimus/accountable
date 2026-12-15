from fastapi import APIRouter

from .. import dashboard
from ..auth import CurrentPerson
from ..db import Conn

router = APIRouter(tags=["dashboard"])


@router.get("/dashboard")
def get_dashboard(conn: Conn, me: CurrentPerson) -> dict:
    return dashboard.build(conn)
