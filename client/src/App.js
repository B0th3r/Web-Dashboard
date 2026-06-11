import { useState, useRef } from "react";
import { useWeather } from "./useWeather";
import { getWeatherIcon, getWindDirection, formatTime, formatDay } from "./weatherUtils";
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer,
} from "recharts";
import "./App.css";

function SearchBar({ onSearch }) {
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [open, setOpen] = useState(false);
  const { searchLocation } = useWeather();
  const timerRef = useRef(null);

  const handleInput = (e) => {
    const val = e.target.value;
    setQuery(val);
    clearTimeout(timerRef.current);
    if (val.length < 2) { setSuggestions([]); setOpen(false); return; }
    timerRef.current = setTimeout(async () => {
      const res = await searchLocation(val);
      setSuggestions(res);
      setOpen(true);
    }, 350);
  };

  const pick = (r) => {
    setQuery(`${r.name}${r.admin1 ? ", " + r.admin1 : ""}, ${r.country}`);
    setOpen(false);
    onSearch(r.latitude, r.longitude, r.timezone);
  };

  return (
    <div className="search-wrap">
      <input
        className="search-input"
        value={query}
        onChange={handleInput}
        placeholder="Search city…"
        onBlur={() => setTimeout(() => setOpen(false), 150)}
      />
      <span className="search-icon">⌕</span>
      {open && suggestions.length > 0 && (
        <ul className="suggestions">
          {suggestions.map((r, i) => (
            <li key={i} onMouseDown={() => pick(r)}>
              <strong>{r.name}</strong>
              <span>{r.admin1 ? ` ${r.admin1},` : ""} {r.country}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function StatCard({ label, value, unit, icon }) {
  return (
    <div className="stat-card">
      <div className="stat-icon">{icon}</div>
      <div className="stat-body">
        <div className="stat-value">{value}<span className="stat-unit">{unit}</span></div>
        <div className="stat-label">{label}</div>
      </div>
    </div>
  );
}

export default function App() {
  const { weather, loading, error, fetchWeather } = useWeather();

  const handleSearch = (lat, lon, tz) => {
    fetchWeather(lat, lon, tz || "auto");
  };

  const c = weather?.current;
  const forecast = weather?.forecast || [];
  const hourly = (weather?.hourly || []).slice(0, 24);

  const chartData = hourly.map((h) => ({
    time: h.time?.slice(11, 16),
    temp: h.temperature,
    precip: h.precipitation_probability,
  }));

  return (
    <div className="app" data-day={c?.is_day ?? 1}>
      <div className="bg-layer" />

      <header className="topbar">
        <div className="brand">
          <span className="brand-icon">◈</span>
          <span className="brand-name">Dash</span>
        </div>
        <SearchBar onSearch={handleSearch} />
        <div className="topbar-right">
          {weather && (
            <span className="tz-badge">{weather.timezone?.replace("_", " ")}</span>
          )}
        </div>
      </header>

      <main className="main">
        {loading && (
          <div className="state-overlay">
            <div className="spinner" />
            <p>Fetching weather…</p>
          </div>
        )}

        {error && !loading && (
          <div className="state-overlay error">
            <span>⚠️</span>
            <p>{error}</p>
          </div>
        )}

        {!loading && weather && (
          <>
            {/* Hero current weather */}
            <section className="hero">
              <div className="hero-left">
                <div className="hero-icon">{getWeatherIcon(c.weather_code, c.is_day)}</div>
                <div>
                  <div className="hero-temp">{Math.round(c.temperature)}°</div>
                  <div className="hero-desc">{c.description}</div>
                  <div className="hero-feels">Feels like {Math.round(c.feels_like)}°</div>
                </div>
              </div>
              <div className="hero-right">
                <div className="location-label">
                  {weather.latitude?.toFixed(2)}°, {weather.longitude?.toFixed(2)}°
                </div>
                <div className="updated-label">Updated {formatTime(c.time)}</div>
              </div>
            </section>

            {/* Stat grid */}
            <section className="stats-grid">
              <StatCard label="Humidity" value={c.humidity} unit="%" />
              <StatCard label="Wind" value={`${Math.round(c.wind_speed)} ${getWindDirection(c.wind_direction)}`} unit=" km/h" />
              <StatCard label="Pressure" value={Math.round(c.pressure)} unit=" hPa" />
              <StatCard label="UV Index" value={c.uv_index ?? "--"} unit="" />
              <StatCard label="Precipitation" value={c.precipitation} unit=" mm" />
              <StatCard label="Visibility" value={c.visibility != null ? (c.visibility / 1000).toFixed(1) : "--"} unit=" km" />
            </section>

            {/* Hourly chart */}
            {chartData.length > 0 && (
              <section className="chart-section">
                <h2 className="section-title">24-Hour Forecast</h2>
                <ResponsiveContainer width="100%" height={180}>
                  <AreaChart data={chartData} margin={{ top: 10, right: 20, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="tempGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--accent)" stopOpacity={0.4} />
                        <stop offset="95%" stopColor="var(--accent)" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="time" tick={{ fontSize: 11, fill: "var(--text-muted)" }} axisLine={false} tickLine={false} interval={3} />
                    <YAxis tick={{ fontSize: 11, fill: "var(--text-muted)" }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{ background: "var(--card-bg)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }}
                      labelStyle={{ color: "var(--text-muted)" }}
                      itemStyle={{ color: "var(--accent)" }}
                    />
                    <Area type="monotone" dataKey="temp" stroke="var(--accent)" strokeWidth={2} fill="url(#tempGrad)" name="Temp °C" dot={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </section>
            )}

            {/* 7-day forecast */}
            {forecast.length > 0 && (
              <section className="forecast-section">
                <h2 className="section-title">7-Day Forecast</h2>
                <div className="forecast-row">
                  {forecast.map((day, i) => (
                    <div className="forecast-card" key={i}>
                      <div className="fc-day">{i === 0 ? "Today" : formatDay(day.date)}</div>
                      <div className="fc-icon">{getWeatherIcon(day.weather_code)}</div>
                      <div className="fc-desc">{day.description}</div>
                      <div className="fc-temps">
                        <span className="fc-high">{Math.round(day.temp_max)}°</span>
                        <span className="fc-low">{Math.round(day.temp_min)}°</span>
                      </div>
                      {day.precipitation_sum > 0 && (
                        <div className="fc-precip">🌧 {day.precipitation_sum}mm</div>
                      )}
                      <div className="fc-sun">
                        <span>↑{formatTime(day.sunrise)}</span>
                        <span>↓{formatTime(day.sunset)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
