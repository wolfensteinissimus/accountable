from fastapi import APIRouter

from .. import people
from ..auth import CurrentPerson

router = APIRouter(tags=["me"])


@router.get("/me")
def me(me: CurrentPerson) -> dict:
    """The person signed in, with the name the app shows for them (R87)."""
    return {"name": people.display_name(me.email), "email": me.email}
