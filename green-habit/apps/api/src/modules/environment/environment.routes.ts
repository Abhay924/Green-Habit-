import { Router } from 'express';
import { sendSuccess } from '../../common/http/apiResponse';

export const environmentRouter = Router();

environmentRouter.get('/overview', async (req, res, next) => {
  try {
    const lat = Number(req.query.lat) || 26.4499; // Kanpur Pilot default
    const lon = Number(req.query.lon) || 80.3319;
    const city = (req.query.city as string) || 'Kanpur';

    const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,wind_speed_10m`;
    const aqiUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=pm2_5,pm10,european_aqi`;

    let weather = null;
    let airQuality = null;
    try {
      const [wRes, aRes] = await Promise.all([
        fetch(weatherUrl, { signal: AbortSignal.timeout(5000) }),
        fetch(aqiUrl, { signal: AbortSignal.timeout(5000) }),
      ]);
      if (wRes.ok) weather = ((await wRes.json()) as { current?: unknown }).current;
      if (aRes.ok) airQuality = ((await aRes.json()) as { current?: unknown }).current;
    } catch {
      // Graceful fallback when offline
    }

    return sendSuccess(res, {
      location: { city, lat, lon },
      weather,
      airQuality,
      provenance: { source: 'Open-Meteo Public Feed', fetchedAt: new Date().toISOString() },
    });
  } catch (err) {
    next(err);
  }
});
