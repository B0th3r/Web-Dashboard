import { useState, useEffect, useCallback } from "react";

export function useWeather() {
  const [weather, setWeather] = useState(null);
  const [location, setLocation] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fetchWeather = useCallback(async (lat, lon, tz = "auto") => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/weather?lat=${lat}&lon=${lon}&timezone=${tz}`);
      if (!res.ok) throw new Error("Failed to fetch weather");
      const data = await res.json();
      setWeather(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const searchLocation = useCallback(async (query) => {
    try {
      const res = await fetch(`/api/geocode?name=${encodeURIComponent(query)}`);
      if (!res.ok) throw new Error("Geocoding failed");
      const data = await res.json();
      return data.results || [];
    } catch (err) {
      setError(err.message);
      return [];
    }
  }, []);

  // Auto-detect location on mount
  useEffect(() => {
    if (!navigator.geolocation) {
      setError("Geolocation not supported");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setLocation({ lat: latitude, lon: longitude });
        fetchWeather(latitude, longitude);
      },
      () => {
        // Default to New York
        setLocation({ lat: 40.7128, lon: -74.006 });
        fetchWeather(40.7128, -74.006);
      }
    );
  }, [fetchWeather]);

  return { weather, location, loading, error, fetchWeather, searchLocation, setLocation };
}
