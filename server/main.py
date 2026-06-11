from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
import httpx

app = FastAPI(title="Dashboard API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

OPEN_METEO_BASE = "https://api.open-meteo.com/v1/forecast"
GEOCODING_BASE = "https://geocoding-api.open-meteo.com/v1/search"

WMO_CODES = {
    0: "Clear sky", 1: "Mainly clear", 2: "Partly cloudy", 3: "Overcast",
    45: "Fog", 48: "Icy fog",
    51: "Light drizzle", 53: "Moderate drizzle", 55: "Dense drizzle",
    61: "Slight rain", 63: "Moderate rain", 65: "Heavy rain",
    71: "Slight snow", 73: "Moderate snow", 75: "Heavy snow", 77: "Snow grains",
    80: "Slight showers", 81: "Moderate showers", 82: "Violent showers",
    85: "Slight snow showers", 86: "Heavy snow showers",
    95: "Thunderstorm", 96: "Thunderstorm w/ hail", 99: "Thunderstorm w/ heavy hail",
}


@app.get("/api/weather")
async def get_weather(
    lat: float = Query(..., description="Latitude"),
    lon: float = Query(..., description="Longitude"),
    timezone: str = Query("auto", description="Timezone (e.g. America/New_York)"),
):
    """Fetch current weather + 7-day forecast from Open-Meteo."""
    params = {
        "latitude": lat,
        "longitude": lon,
        "timezone": timezone,
        "temperature_unit": "fahrenheit",
        "current": [
            "temperature_2m",
            "apparent_temperature",
            "relative_humidity_2m",
            "wind_speed_10m",
            "wind_direction_10m",
            "weather_code",
            "is_day",
            "precipitation",
            "surface_pressure",
            "visibility",
            "uv_index",
        ],
        "daily": [
            "temperature_2m_max",
            "temperature_2m_min",
            "weather_code",
            "precipitation_sum",
            "wind_speed_10m_max",
            "sunrise",
            "sunset",
        ],
        "hourly": [
            "temperature_2m",
            "weather_code",
            "precipitation_probability",
        ],
        "forecast_days": 7,
    }

    async with httpx.AsyncClient() as client:
        resp = await client.get(OPEN_METEO_BASE, params=params, timeout=10)

    if resp.status_code != 200:
        raise HTTPException(status_code=502, detail="Failed to fetch weather data")

    raw = resp.json()
    current = raw.get("current", {})
    daily = raw.get("daily", {})
    hourly = raw.get("hourly", {})

    # Build next 24 hours of hourly data
    hourly_out = []
    for i in range(min(24, len(hourly.get("time", [])))):
        hourly_out.append({
            "time": hourly["time"][i],
            "temperature": hourly["temperature_2m"][i],
            "weather_code": hourly["weather_code"][i],
            "precipitation_probability": hourly["precipitation_probability"][i],
            "description": WMO_CODES.get(hourly["weather_code"][i], "Unknown"),
        })

    # Build 7-day forecast
    forecast = []
    for i in range(len(daily.get("time", []))):
        forecast.append({
            "date": daily["time"][i],
            "temp_max": daily["temperature_2m_max"][i],
            "temp_min": daily["temperature_2m_min"][i],
            "weather_code": daily["weather_code"][i],
            "description": WMO_CODES.get(daily["weather_code"][i], "Unknown"),
            "precipitation_sum": daily["precipitation_sum"][i],
            "wind_speed_max": daily["wind_speed_10m_max"][i],
            "sunrise": daily["sunrise"][i],
            "sunset": daily["sunset"][i],
        })

    return {
        "current": {
            "temperature": current.get("temperature_2m"),
            "feels_like": current.get("apparent_temperature"),
            "humidity": current.get("relative_humidity_2m"),
            "wind_speed": current.get("wind_speed_10m"),
            "wind_direction": current.get("wind_direction_10m"),
            "weather_code": current.get("weather_code"),
            "description": WMO_CODES.get(current.get("weather_code", -1), "Unknown"),
            "is_day": current.get("is_day"),
            "precipitation": current.get("precipitation"),
            "pressure": current.get("surface_pressure"),
            "visibility": current.get("visibility"),
            "uv_index": current.get("uv_index"),
            "time": current.get("time"),
        },
        "hourly": hourly_out,
        "forecast": forecast,
        "units": raw.get("current_units", {}),
        "latitude": raw.get("latitude"),
        "longitude": raw.get("longitude"),
        "timezone": raw.get("timezone"),
    }


@app.get("/api/geocode")
async def geocode(name: str = Query(..., description="City or place name")):
    """Reverse geocode a place name to lat/lon via Open-Meteo."""
    async with httpx.AsyncClient() as client:
        resp = await client.get(
            GEOCODING_BASE,
            params={"name": name, "count": 5, "language": "en", "format": "json"},
            timeout=10,
        )
    if resp.status_code != 200:
        raise HTTPException(status_code=502, detail="Geocoding failed")

    data = resp.json()
    results = data.get("results", [])
    return {
        "results": [
            {
                "name": r.get("name"),
                "country": r.get("country"),
                "admin1": r.get("admin1"),
                "latitude": r.get("latitude"),
                "longitude": r.get("longitude"),
                "timezone": r.get("timezone"),
            }
            for r in results
        ]
    }


@app.get("/health")
async def health():
    return {"status": "ok"}
