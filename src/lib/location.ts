import * as Location from 'expo-location';
import { Platform } from 'react-native';

export interface Coordinates {
  latitude: number;
  longitude: number;
  accuracy?: number | null;
}

export interface LocationResult {
  coords: Coordinates | null;
  error: string | null;
  permissionDenied?: boolean;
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
          resolve({
            coords: {
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
              accuracy: pos.coords.accuracy,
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
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      return {
        coords: null,
        error: 'Location permission was denied. Please enable GPS in phone settings.',
        permissionDenied: true,
      };
    }

    // Fast path: reuse a fresh OS GPS fix (<= 30s old) so Start Journey responds instantly
    const recent = await Location.getLastKnownPositionAsync({
      maxAge: 30000,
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

    // Fresh fix capped at 5 seconds so indoor GPS never stalls the button
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    try {
      const position = await Promise.race<Location.LocationObject | null>([
        Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        }),
        new Promise<null>((resolve) => {
          timeoutId = setTimeout(() => resolve(null), 5000);
        }),
      ]);
      if (timeoutId) clearTimeout(timeoutId);

      if (position) {
        return {
          coords: {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: position.coords.accuracy,
          },
          error: null,
        };
      }
    } catch {
      if (timeoutId) clearTimeout(timeoutId);
    }

    // Fallback to last known fix if the 5-second indoor lock timed out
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
      error: 'Could not lock GPS signal. Make sure Location Services are turned on.',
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
      const results = await Location.reverseGeocodeAsync({ latitude, longitude });
      const place = results?.[0];
      if (!place) return null;

      const streetParts = [place.name, place.street, place.district].filter(
        (part, idx, arr) => Boolean(part) && arr.indexOf(part) === idx
      );
      const street = streetParts.join(', ');
      const city = place.city || place.subregion || place.district || '';
      const state = place.region || '';
      const pincode = (place.postalCode || '').replace(/\D/g, '').slice(0, 6);
      const formatted = [street, city, state, pincode].filter(Boolean).join(', ');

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
      addr.city || addr.town || addr.village || addr.state_district || addr.county || '';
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