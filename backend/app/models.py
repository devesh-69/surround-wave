from typing import Dict, Literal, Optional
from pydantic import BaseModel, Field

MotionType = Literal["static", "orbit_cw", "orbit_ccw", "pendulum", "figure8"]
RoomType = Literal["dry", "studio", "concert_hall", "cathedral"]
OutputFormat = Literal["binaural_flac", "surround_5_1_flac"]


class StemConfig(BaseModel):
    azimuth: float = Field(0.0, ge=-180.0, le=180.0, description="Horizontal angle in degrees (0=front, +90=left, -90=right, 180=back)")
    elevation: float = Field(0.0, ge=-45.0, le=60.0, description="Vertical angle in degrees")
    distance: float = Field(1.4, ge=0.6, le=3.5, description="Virtual distance in meters")
    gain_db: float = Field(0.0, ge=-24.0, le=12.0, description="Gain adjustment in dB")
    motion: MotionType = "static"
    speed: float = Field(0.05, ge=0.005, le=0.25, description="Motion speed in Hz")
    muted: bool = False
    solo: bool = False


class RenderRequest(BaseModel):
    stems: Dict[str, StemConfig]
    room_type: RoomType = "concert_hall"
    reverb_wet: float = Field(0.20, ge=0.0, le=0.55)
    output_format: OutputFormat = "binaural_flac"


class AudioInfo(BaseModel):
    track_id: str
    filename: str
    sample_rate: int
    channels: int
    bit_depth: int
    duration: float
    has_cover_art: bool = False
    separated: bool = False


class JobStatus(BaseModel):
    job_id: str
    track_id: str
    kind: Literal["separate", "render"]
    status: Literal["queued", "running", "completed", "failed"]
    progress: float = 0.0
    message: str = ""
    output_filename: Optional[str] = None
    error: Optional[str] = None
