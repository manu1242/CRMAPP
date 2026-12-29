import type { MediaLibraryPermissionResponse } from 'expo-image-picker';

/**
 * Photo picking needs NO photo-library permission: `ImagePicker.launchImageLibraryAsync` opens the system
 * picker (PHPicker on iOS 14+, the Android photo picker), where the user chooses the images and the app only
 * receives those. Asking for library access first showed an unnecessary "Allow access to your photo library?"
 * prompt (App Store guideline 5.1.1), so screens call this instead of `requestMediaLibraryPermissionsAsync`.
 * It keeps their existing "granted" checks working without prompting.
 */
export async function photoLibraryAccess(): Promise<MediaLibraryPermissionResponse> {
  return {
    granted: true,
    status: 'granted' as MediaLibraryPermissionResponse['status'],
    canAskAgain: true,
    expires: 'never',
    accessPrivileges: 'all',
  };
}
