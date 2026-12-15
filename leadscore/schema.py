from pathlib import Path
from typing import Literal

import pandas as pd
from pydantic import BaseModel, ConfigDict, Field

ROOT = Path(__file__).resolve().parents[1]
ARTIFACTS = ROOT / "artifacts"
DATA = ROOT / "data" / "enquiries.csv"
COURSES = ("JEE", "MHT-CET", "NEET", "Foundation", "CUET")
SOURCES = ("Instagram", "Referral", "Website", "Google Ads", "Walk-in", "Education Fair")
LOCATIONS = ("Thane", "Mumbai", "Navi Mumbai", "Dombivli", "Kalyan", "Other")
CATEGORIES = ["course", "source", "location"]
NUMERIC = ["response_time_minutes", "followups"]
FEATURES = CATEGORIES + NUMERIC


def load_enquiries(path: Path = DATA) -> pd.DataFrame:
    """Load enquiries CSV and normalize columns to the model's canonical schema."""
    frame = pd.read_csv(path)
    if "num_follow_ups" in frame.columns and "followups" not in frame.columns:
        frame = frame.rename(columns={"num_follow_ups": "followups"})
    if "outcome" in frame.columns and "joined" not in frame.columns:
        labels = frame["outcome"].str.strip().str.lower()
        if not labels.isin(["joined", "not joined"]).all():
            raise ValueError("Every outcome must be Joined or Not joined.")
        frame["joined"] = labels.eq("joined").astype(int)
    return frame


class Enquiry(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, str_strip_whitespace=True)
    course: Literal[*COURSES]
    source: Literal[*SOURCES]
    location: Literal[*LOCATIONS]
    response_time_minutes: int = Field(ge=0, le=10080)
    followups: int = Field(ge=0, le=50, description="Follow-ups already completed at the scoring time.")


class NamedEnquiry(Enquiry):
    name: str = Field(min_length=1, max_length=80)


class Workflow(BaseModel):
    model_config = ConfigDict(extra="forbid")
    status: Literal["New", "In progress", "Contacted"]
