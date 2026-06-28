"use strict";

const API_KEY = "6cd881b565b823791ab9d0636d80779d";
const BASE_URL = "https://api.openweathermap.org/data/2.5";
const DEMO_CITY = "Cupertino";

const state = {
  unit: "metric",
  currentCity: "",
  currentCoords: null,
  weatherData: null,
  forecastData: null,
};

const $ = (id) => document.getElementById(id);

const els = {
  app: $("app"),
  loader: $("loader"),
  form: $("searchForm"),
  input: $("cityInput"),
  error: $("errorMessage"),
  recent: $("recentSearches"),
  locationBtn: $("locationBtn"),
  refreshBtn: $("refreshBtn"),
  unitBtn: $("unitBtn"),
  themeBtn: $("themeBtn"),
  dateText: $("dateText"),
  city: $("cityName"),
  country: $("countryName"),
  condition: $("conditionText"),
  icon: $("weatherIcon"),
  temp: $("temperature"),
  feels: $("feelsLike"),
  humidity: $("humidity"),
  wind: $("wind"),
  pressure: $("pressure"),
  visibility: $("visibility"),
  sunrise: $("sunrise"),
  sunset: $("sunset"),
  feelsCard: $("feelsLikeCard"),
  aqi: $("aqi"),
  aqiStatus: $("aqiStatus"),
  aqiDescription: $("aqiDescription"),
  pm25: $("pm25"),
  pm10: $("pm10"),
  forecast: $("forecastList"),
};

document.addEventListener("DOMContentLoaded", () => {
  applySavedTheme();
  removeDemoRecentSearches();
  loadRecentSearches();
  bindEvents();
  getLocationWeather();
});

function bindEvents() {
  els.form.addEventListener("submit", (event) => {
    event.preventDefault();
    const city = els.input.value.trim();

    if (!city) {
      showError("Please enter a city name.");
      return;
    }

    loadCityWeather(city);
  });

  els.locationBtn.addEventListener("click", getLocationWeather);
  els.refreshBtn.addEventListener("click", refreshCurrentWeather);
  els.unitBtn.addEventListener("click", toggleUnit);
  els.themeBtn.addEventListener("click", toggleTheme);
}

async function loadCityWeather(city) {
  showLoading();
  clearError();

  try {
    if (!hasApiKey()) {
      loadDemoWeather(city);
      showInfo("Demo mode is active. Add your OpenWeatherMap API key in script.js for live weather.");
      return;
    }

    const weatherData = await getCurrentWeather(city);
    const forecastData = await getForecast(city);
    const aqiData = await getOptionalAirQuality(weatherData.coord.lat, weatherData.coord.lon);

    commitWeatherData(weatherData, forecastData, aqiData);
    if (!aqiData) showInfo("Weather updated. Air quality data is unavailable for this location right now.");
    saveRecentSearch(weatherData.name);
    loadRecentSearches();
    els.input.value = "";
  } catch (error) {
    showError(error.message || "Unable to fetch weather data.");
  } finally {
    hideLoading();
  }
}

async function loadWeatherByCoords(lat, lon) {
  showLoading();
  clearError();

  try {
    if (!hasApiKey()) {
      loadDemoWeather(DEMO_CITY);
      showInfo("Demo mode is active. Add your OpenWeatherMap API key in script.js for live weather.");
      return;
    }

    const weatherUrl = BASE_URL + "/weather?lat=" + lat + "&lon=" + lon + "&appid=" + API_KEY + "&units=metric";
    const forecastUrl = BASE_URL + "/forecast?lat=" + lat + "&lon=" + lon + "&appid=" + API_KEY + "&units=metric";
    const [weatherResponse, forecastResponse] = await Promise.all([
      fetch(weatherUrl),
      fetch(forecastUrl),
    ]);

    if (!weatherResponse.ok || !forecastResponse.ok) {
      throw new Error("Unable to load weather for your location.");
    }

    const weatherData = await weatherResponse.json();
    const forecastData = await forecastResponse.json();
    const aqiData = await getOptionalAirQuality(weatherData.coord.lat, weatherData.coord.lon);

    commitWeatherData(weatherData, forecastData, aqiData);
    if (!aqiData) showInfo("Weather updated. Air quality data is unavailable for this location right now.");
  } catch (error) {
    showError(error.message || "Location weather unavailable. Showing demo weather instead.");
    loadDemoWeather(DEMO_CITY);
  } finally {
    hideLoading();
  }
}

async function getCurrentWeather(city) {
  const response = await fetch(BASE_URL + "/weather?q=" + encodeURIComponent(city) + "&appid=" + API_KEY + "&units=metric");

  if (!response.ok) {
    throw new Error(response.status === 404 ? "City not found. Try another search." : "Weather service is unavailable.");
  }

  return response.json();
}

async function getForecast(city) {
  const response = await fetch(BASE_URL + "/forecast?q=" + encodeURIComponent(city) + "&appid=" + API_KEY + "&units=metric");

  if (!response.ok) {
    throw new Error("Forecast data is unavailable.");
  }

  return response.json();
}

async function getAirQuality(lat, lon) {
  const response = await fetch(BASE_URL + "/air_pollution?lat=" + lat + "&lon=" + lon + "&appid=" + API_KEY);

  if (!response.ok) {
    throw new Error("Air quality data is unavailable.");
  }

  return response.json();
}

async function getOptionalAirQuality(lat, lon) {
  try {
    return await getAirQuality(lat, lon);
  } catch {
    return null;
  }
}

function getLocationWeather() {
  if (!hasApiKey()) {
    loadDemoWeather(DEMO_CITY);
    showInfo("Demo mode is active. Add your OpenWeatherMap API key in script.js for live weather.");
    return;
  }

  if (!navigator.geolocation) {
    showError("Geolocation is not supported. Showing New York instead.");
    loadCityWeather("New York");
    return;
  }

  navigator.geolocation.getCurrentPosition(
    ({ coords }) => loadWeatherByCoords(coords.latitude, coords.longitude),
    () => {
      showError("Location permission denied. Showing New York instead.");
      loadCityWeather("New York");
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 300000 }
  );
}

function updateUI(weatherData) {
  const weather = weatherData.weather[0];

  els.dateText.textContent = new Intl.DateTimeFormat("en", {
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(new Date());

  els.city.textContent = weatherData.name;
  els.country.textContent = weatherData.sys.country;
  els.condition.textContent = weather.description;
  els.icon.src = weather.icon.startsWith("data:") ? weather.icon : "https://openweathermap.org/img/wn/" + weather.icon + "@4x.png";
  els.icon.alt = weather.description;
  els.temp.textContent = formatTemp(weatherData.main.temp);
  els.feels.textContent = formatTemp(weatherData.main.feels_like);
  els.feelsCard.textContent = formatTemp(weatherData.main.feels_like);
  els.humidity.textContent = weatherData.main.humidity + "%";
  els.wind.textContent = formatWind(weatherData.wind.speed);
  els.pressure.textContent = weatherData.main.pressure + " hPa";
  els.visibility.textContent = (weatherData.visibility / 1000).toFixed(1) + " km";
  els.sunrise.textContent = formatTime(weatherData.sys.sunrise, weatherData.timezone);
  els.sunset.textContent = formatTime(weatherData.sys.sunset, weatherData.timezone);

  setWeatherBackground(weather.main);
  replayFade();
}

function updateForecastUI(forecastData) {
  els.forecast.innerHTML = "";

  getDailyForecasts(forecastData.list).forEach((day) => {
    const card = document.createElement("article");
    card.className = "fade";
    const iconSrc = day.icon.startsWith("data:") ? day.icon : "https://openweathermap.org/img/wn/" + day.icon + "@4x.png";
    card.innerHTML = '<h3>' + formatDay(day.date) + '</h3><img src="' + iconSrc + '" alt="' + day.description + '"><div class="forecastTemp"><span>' + formatTemp(day.max) + '</span><span>' + formatTemp(day.min) + '</span></div><p>' + day.description + '</p>';
    els.forecast.appendChild(card);
  });
}

function updateAirQualityUI(aqiData) {
  const air = aqiData.list[0];
  const status = getAqiStatus(air.main.aqi);

  els.aqi.textContent = air.main.aqi;
  els.aqiStatus.textContent = status.label;
  els.aqiStatus.className = status.className;
  els.aqiDescription.textContent = status.description;
  els.pm25.textContent = air.components.pm2_5.toFixed(1) + " µg/m³";
  els.pm10.textContent = air.components.pm10.toFixed(1) + " µg/m³";
}

function showAirQualityUnavailable() {
  els.aqi.textContent = "--";
  els.aqiStatus.textContent = "Unavailable";
  els.aqiStatus.className = "unavailable";
  els.aqiDescription.textContent = "AQI data could not be loaded for this location.";
  els.pm25.textContent = "-- µg/m³";
  els.pm10.textContent = "-- µg/m³";
}

function toggleTheme() {
  const isDark = document.body.classList.toggle("dark");
  localStorage.setItem("weatherTheme", isDark ? "dark" : "light");
  els.themeBtn.textContent = isDark ? "☀" : "☾";
}

function saveRecentSearch(city) {
  const saved = JSON.parse(localStorage.getItem("recentCities")) || [];
  const updated = [city, ...saved.filter((item) => item.toLowerCase() !== city.toLowerCase())].slice(0, 5);
  localStorage.setItem("recentCities", JSON.stringify(updated));
}

function removeDemoRecentSearches() {
  if (!hasApiKey()) return;
  const saved = JSON.parse(localStorage.getItem("recentCities")) || [];
  const cleaned = saved.filter((city) => city.toLowerCase() !== DEMO_CITY.toLowerCase());
  if (cleaned.length !== saved.length) localStorage.setItem("recentCities", JSON.stringify(cleaned));
}

function loadRecentSearches() {
  const saved = JSON.parse(localStorage.getItem("recentCities")) || [];
  els.recent.innerHTML = "";

  if (!saved.length) {
    els.recent.textContent = "Your searched cities will appear here.";
    return;
  }

  saved.forEach((city) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = city;
    button.addEventListener("click", () => loadCityWeather(city));
    els.recent.appendChild(button);
  });
}

function showLoading() {
  els.loader.classList.add("active");
  els.loader.setAttribute("aria-hidden", "false");
}

function hideLoading() {
  els.loader.classList.remove("active");
  els.loader.setAttribute("aria-hidden", "true");
}

function refreshCurrentWeather() {
  if (state.currentCity) {
    loadCityWeather(state.currentCity);
    return;
  }

  if (state.currentCoords) {
    loadWeatherByCoords(state.currentCoords.lat, state.currentCoords.lon);
    return;
  }

  getLocationWeather();
}

function toggleUnit() {
  state.unit = state.unit === "metric" ? "imperial" : "metric";
  els.unitBtn.textContent = state.unit === "metric" ? "°C" : "°F";

  if (state.weatherData) updateUI(state.weatherData);
  if (state.forecastData) updateForecastUI(state.forecastData);
}

function commitWeatherData(weatherData, forecastData, aqiData) {
  state.currentCity = weatherData.name;
  state.currentCoords = weatherData.coord;
  state.weatherData = weatherData;
  state.forecastData = forecastData;
  updateUI(weatherData);
  updateForecastUI(forecastData);
  if (aqiData) updateAirQualityUI(aqiData);
  else showAirQualityUnavailable();
}

function loadDemoWeather(city) {
  const demo = createDemoBundle(city || DEMO_CITY);
  commitWeatherData(demo.weatherData, demo.forecastData, demo.aqiData);
  saveRecentSearch(demo.weatherData.name);
  loadRecentSearches();
  els.input.value = "";
}

function createDemoBundle(city) {
  const now = Math.floor(Date.now() / 1000);
  const icon = createWeatherSvg("clear");
  const safeCity = toTitleCase(city);

  return {
    weatherData: {
      name: safeCity,
      coord: { lat: 37.323, lon: -122.032 },
      timezone: -25200,
      visibility: 10000,
      weather: [{ main: "Clear", description: "sunny intervals", icon }],
      main: { temp: 24, feels_like: 25, humidity: 58, pressure: 1016 },
      wind: { speed: 3.4 },
      sys: { country: "US", sunrise: now - 14400, sunset: now + 10800 },
    },
    forecastData: {
      list: Array.from({ length: 5 }, (_, index) => {
        const base = 22 + index;
        return {
          dt_txt: new Date(Date.now() + index * 86400000).toISOString().slice(0, 10) + " 12:00:00",
          main: { temp_min: base - 4, temp_max: base + 3 },
          weather: [{ description: ["clear sky", "few clouds", "light breeze", "sunny", "partly cloudy"][index], icon }],
        };
      }),
    },
    aqiData: {
      list: [{ main: { aqi: 1 }, components: { pm2_5: 6.8, pm10: 14.2 } }],
    },
  };
}

function hasApiKey() {
  return API_KEY && API_KEY !== "YOUR_API_KEY";
}

function applySavedTheme() {
  const saved = localStorage.getItem("weatherTheme");
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const theme = saved || (prefersDark ? "dark" : "light");

  if (theme === "dark") document.body.classList.add("dark");
  els.themeBtn.textContent = theme === "dark" ? "☀" : "☾";
}

function getDailyForecasts(list) {
  const grouped = new Map();

  list.forEach((item) => {
    const date = item.dt_txt.split(" ")[0];
    if (!grouped.has(date)) grouped.set(date, []);
    grouped.get(date).push(item);
  });

  return [...grouped.values()].slice(0, 5).map((entries) => {
    const display = entries.find((item) => item.dt_txt.includes("12:00:00")) || entries[0];
    return {
      date: display.dt_txt,
      icon: display.weather[0].icon,
      description: display.weather[0].description,
      min: Math.min(...entries.map((item) => item.main.temp_min)),
      max: Math.max(...entries.map((item) => item.main.temp_max)),
    };
  });
}

function formatTemp(value) {
  const temp = state.unit === "metric" ? value : value * 1.8 + 32;
  return Math.round(temp) + (state.unit === "metric" ? "°C" : "°F");
}

function formatWind(value) {
  return state.unit === "metric" ? value.toFixed(1) + " m/s" : (value * 2.237).toFixed(1) + " mph";
}

function formatTime(unixSeconds, timezoneOffset) {
  return new Intl.DateTimeFormat("en", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "UTC",
  }).format(new Date((unixSeconds + timezoneOffset) * 1000));
}

function formatDay(dateText) {
  return new Intl.DateTimeFormat("en", { weekday: "short" }).format(new Date(dateText));
}

function getAqiStatus(score) {
  if (score === 1) return { label: "Good", className: "good", description: "Air quality is healthy today." };
  if (score === 2) return { label: "Moderate", className: "moderate", description: "Air quality is acceptable today." };
  return { label: "Poor", className: "poor", description: "Air quality may affect sensitive groups." };
}

function setWeatherBackground(condition) {
  const classes = ["weather-clear", "weather-clouds", "weather-rain", "weather-drizzle", "weather-thunderstorm", "weather-snow", "weather-mist", "weather-haze", "weather-fog"];
  const next = "weather-" + condition.toLowerCase();
  els.app.classList.remove(...classes);
  els.app.classList.add(classes.includes(next) ? next : "weather-clear");
}

function createWeatherSvg(type) {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160"><defs><linearGradient id="g" x1="0" x2="1" y1="0" y2="1"><stop stop-color="#fff7ad"/><stop offset="1" stop-color="#f59e0b"/></linearGradient></defs><circle cx="80" cy="80" r="38" fill="url(#g)"/><g stroke="#fff" stroke-width="10" stroke-linecap="round" opacity=".9"><path d="M80 16v18M80 126v18M16 80h18M126 80h18M35 35l13 13M112 112l13 13M125 35l-13 13M48 112l-13 13"/></g></svg>';
  return "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(svg);
}

function toTitleCase(value) {
  return value
    .trim()
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}

function replayFade() {
  const hero = $("hero");
  hero.classList.remove("fade");
  void hero.offsetWidth;
  hero.classList.add("fade");
}

function showError(message) {
  els.error.className = "error";
  els.error.textContent = message;
}

function showInfo(message) {
  els.error.className = "error info";
  els.error.textContent = message;
}

function clearError() {
  els.error.className = "error";
  els.error.textContent = "";
}
