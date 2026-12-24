import * as ImagePicker from 'expo-image-picker';
import { supabase } from './supabase';

export interface AvatarUploadResult {
  url: string | null;
  error: string | null;
  cancelled?: boolean;
}

/**
 * Opens gallery, crops 1:1, uploads to Supabase Storage 'avatars/{userId}/avatar.jpg',
 * and returns a cache-busted public URL. Works on both Web and Native.
 */
export async function pickAndUploadAvatar(
  userId: string,
  variant: 'devotee' | 'priest' = 'devotee'
): Promise<AvatarUploadResult> {
  try {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      return {
        url: null,
        error: 'Photo library permission is required to update your profile picture.',
      };
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.75,
    });

    if (result.canceled || !result.assets?.[0]?.uri) {
      return { url: null, error: null, cancelled: true };
    }

    const asset = result.assets[0];
    const response = await fetch(asset.uri);
    const arrayBuffer = await response.arrayBuffer();

    const mimeType = asset.mimeType || 'image/jpeg';
    const ext = mimeType.includes('png')
      ? 'png'
      : mimeType.includes('webp')
      ? 'webp'
      : 'jpg';

    const filePath = `${userId}/${variant}-avatar.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from('avatars')
      .upload(filePath, arrayBuffer, {
        contentType: mimeType,
        upsert: true,
      });

    if (uploadError) {
      return { url: null, error: uploadError.message };
    }

    const { data } = supabase.storage.from('avatars').getPublicUrl(filePath);
    const publicUrl = `${data.publicUrl}?t=${Date.now()}`;

    return { url: publicUrl, error: null };
  } catch (err: any) {
    return {
      url: null,
      error: err?.message || 'Failed to upload profile photo.',
    };
  }
}