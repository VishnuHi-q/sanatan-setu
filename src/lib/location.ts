import * as Location from 'expo-location';
import { Platform } from 'react-native';

export interface Coordinates {
  latitude: number;
  longitude: number;
  accuracy?: number | null;
}

export const MAX_WEB_ACCURACY_METERS = 5000;

export interface LocationResult {
  coords: Coordinates | null;
  error: string | null;
  permissionDenied?: boolean;
  lowAccuracy?: boolean;
}

export interface ResolvedAddress {
  street: string;
  city: string;
  state: string;
  pincode: string;
  formatted: string;
}

/**
 * Gets current GPS coordinates on both Android/iOS (expo-location) and Web (browser geolocation).
 */
export async function getCurrentCoordinates(): Promise<LocationResult> {
  if (Platform.OS === 'web') {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      return {
        coords: null,
        error: 'Geolocation is not supported in this browser.',
      };
    }

    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const acc = pos.coords.accuracy;
          if (
            typeof acc === 'number' &&
            Number.isFinite(acc) &&
            acc > MAX_WEB_ACCURACY_METERS
          ) {
            resolve({
              coords: null,
              lowAccuracy: true,
              error: `Approximate network location detected (~${Math.round(
                acc / 1000
              )} km accuracy). Please pick your city manually or pin your location from a phone with GPS.`,
            });
            return;
          }
          resolve({
            coords: {
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
              accuracy: acc,
            },
            error: null,
          });
        },
        (err) => {
          resolve({
            coords: null,
            error: err.message || 'Location permission denied.',
            permissionDenied: err.code === 1,
          });
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 }
      );
    });
  }

  try {
    const servicesEnabled = await Location.hasServicesEnabledAsync();
    if (!servicesEnabled) {
      return {
        coords: null,
        error:
          'Phone Location (GPS) is turned off. Please enable Location in quick settings.',
      };
    }

    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      return {
        coords: null,
        error:
          'Location permission was denied. Please enable GPS in phone settings.',
        permissionDenied: true,
      };
    }

    // Fast path: reuse a fresh OS GPS fix (<= 60s old)
    const recent = await Location.getLastKnownPositionAsync({
      maxAge: 60000,
    });
    if (recent) {
      return {
        coords: {
          latitude: recent.coords.latitude,
          longitude: recent.coords.longitude,
          accuracy: recent.coords.accuracy,
        },
        error: null,
      };
    }

    const tryLock = async (
      accuracy: Location.LocationAccuracy,
      timeoutMs: number
    ): Promise<Location.LocationObject | null> => {
      let timeoutId: ReturnType<typeof setTimeout> | undefined;
      try {
        const pos = await Promise.race<Location.LocationObject | null>([
          Location.getCurrentPositionAsync({ accuracy }),
          new Promise<null>((resolve) => {
            timeoutId = setTimeout(() => resolve(null), timeoutMs);
          }),
        ]);
        if (timeoutId) clearTimeout(timeoutId);
        return pos;
      } catch {
        if (timeoutId) clearTimeout(timeoutId);
        return null;
      }
    };

    // 1. Try Balanced accuracy (8s)
    const balanced = await tryLock(Location.Accuracy.Balanced, 8000);
    if (balanced) {
      return {
        coords: {
          latitude: balanced.coords.latitude,
          longitude: balanced.coords.longitude,
          accuracy: balanced.coords.accuracy,
        },
        error: null,
      };
    }

    // 2. Indoor fallback: Low accuracy (Wi-Fi / Cell tower lock in ~2-4s)
    const low = await tryLock(Location.Accuracy.Low, 4000);
    if (low) {
      return {
        coords: {
          latitude: low.coords.latitude,
          longitude: low.coords.longitude,
          accuracy: low.coords.accuracy,
        },
        error: null,
      };
    }

    // 3. Final fallback: last known OS location
    const lastKnown = await Location.getLastKnownPositionAsync();
    if (lastKnown) {
      return {
        coords: {
          latitude: lastKnown.coords.latitude,
          longitude: lastKnown.coords.longitude,
          accuracy: lastKnown.coords.accuracy,
        },
        error: null,
      };
    }

    return {
      coords: null,
      error:
        'Could not lock GPS signal. Make sure Location Services are turned on.',
    };
  } catch (err: any) {
    return {
      coords: null,
      error: err?.message || 'Unable to access device GPS.',
    };
  }
}

/**
 * Starts live GPS coords tracking (for priest En Route updates) and returns a cleanup function.
 */
export async function watchLiveCoordinates(
  onUpdate: (coords: Coordinates) => void,
  onError?: (message: string) => void
): Promise<() => void> {
  if (Platform.OS === 'web') {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      onError?.('Geolocation is not supported in this browser.');
      return () => {};
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        onUpdate({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        });
      },
      (err) => {
        onError?.(err.message || 'Unable to track live GPS.');
      },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }

  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      onError?.('Location permission denied.');
      return () => {};
    }

    const subscription = await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.Balanced,
        timeInterval: 10000,
        distanceInterval: 25,
      },
      (position) => {
        onUpdate({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
        });
      }
    );

    return () => {
      subscription.remove();
    };
  } catch (err: any) {
    onError?.(err?.message || 'Failed to start live GPS watch.');
    return () => {};
  }
}

/**
 * Converts latitude/longitude into clean street, city, state, and pincode fields.
 */
export async function reverseGeocodeLocation(
  latitude: number,
  longitude: number
): Promise<ResolvedAddress | null> {
  try {
    if (Platform.OS !== 'web') {
      const results = await Location.reverseGeocodeAsync({
        latitude,
        longitude,
      });
      const place = results?.[0];
      if (!place) return null;

      const streetParts = [place.name, place.street, place.district].filter(
        (part, idx, arr) => Boolean(part) && arr.indexOf(part) === idx
      );
      const street = streetParts.join(', ');
      const city = place.city || place.subregion || place.district || '';
      const state = place.region || '';
      const pincode = (place.postalCode || '').replace(/\D/g, '').slice(0, 6);
      const formatted = [street, city, state, pincode]
        .filter(Boolean)
        .join(', ');

      return { street, city, state, pincode, formatted };
    }

    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&accept-language=en`
    );
    if (!res.ok) return null;
    const data = await res.json();
    const addr = data?.address || {};

    const streetParts = [
      addr.house_number,
      addr.road,
      addr.neighbourhood || addr.suburb || addr.residential,
    ].filter(Boolean);
    const street = streetParts.join(', ');
    const city =
      addr.city ||
      addr.town ||
      addr.village ||
      addr.state_district ||
      addr.county ||
      '';
    const state = addr.state || '';
    const pincode = String(addr.postcode || '')
      .replace(/\D/g, '')
      .slice(0, 6);
    const formatted = [street, city, state, pincode].filter(Boolean).join(', ');

    return { street, city, state, pincode, formatted };
  } catch {
    return null;
  }
}

/**
 * Calculates straight-line distance in kilometers between two GPS points (Haversine).
 */
export function calculateDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

/**
 * Builds a Google Maps navigation link, always preferring exact GPS coordinates over text.
 */
export function buildGoogleMapsUrl(params: {
  latitude?: number | null;
  longitude?: number | null;
  address?: string | null;
}): string {
  const { latitude, longitude, address } = params;
  const hasCoords =
    typeof latitude === 'number' &&
    typeof longitude === 'number' &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude);

  const destination = hasCoords
    ? `${latitude},${longitude}`
    : encodeURIComponent((address || '').trim());

  return `https://www.google.com/maps/dir/?api=1&destination=${destination}&travelmode=driving`;
}

/**
 * Joins street address and city without duplicating city, state, or PIN words.
 */
export function formatUniqueAddress(
  address?: string | null,
  city?: string | null
): string {
  const addr = (address || '').trim();
  const cty = (city || '').trim();
  if (!addr) return cty;
  if (!cty) return addr;
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/[\s,()\-./\\]+/g, ' ')
      .trim();
  const addrNorm = norm(addr);
  const ctyNorm = norm(cty);
  if (!ctyNorm || addrNorm.includes(ctyNorm)) return addr;
  const addrWords = new Set(addrNorm.split(/\s+/).filter(Boolean));
  const ctyWords = ctyNorm.split(/\s+/).filter(Boolean);
  if (ctyWords.length > 0 && ctyWords.every((w) => addrWords.has(w))) {
    return addr;
  }
  return `${addr}, ${cty}`;
}
