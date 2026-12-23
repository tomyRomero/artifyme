import { Linking } from 'react-native';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { getArtwork } from '@/api/artworks';
import { alertError, showAlert } from '@/lib/alerts';
import { useHaptics } from '@/lib/haptics';
import { saveImage, shareImage } from '@/lib/images';
import { artworkKeys, useDeleteArtwork } from './use-artworks';

const FRESH_LINKS_MS = 10 * 60_000;

export function useArtworkActions() {
  const queryClient = useQueryClient();
  const deletion = useDeleteArtwork();
  const haptic = useHaptics();

  // The gallery only has links to thumbnails
  const imageUrl = async (id: string): Promise<string | null> => {
    const artwork = await queryClient.fetchQuery({
      queryKey: artworkKeys.detail(id),
      queryFn: ({ signal }) => getArtwork(id, signal),
      staleTime: FRESH_LINKS_MS,
    });
    if (!artwork?.aiImageUrl) {
      showAlert('No painting yet', 'There is nothing to share or save.');
      return null;
    }
    return artwork.aiImageUrl;
  };

  return {
    share: async (id: string) => {
      try {
        const url = await imageUrl(id);
        if (url) {
          await shareImage(url);
        }
      } catch (error) {
        alertError('Couldn’t share this painting', error);
      }
    },

    save: async (id: string): Promise<boolean> => {
      try {
        const url = await imageUrl(id);
        if (!url) {
          return false;
        }
        const saved = await saveImage(url);
        if (!saved) {
          showAlert(
            'Allow ArtifyMe to add photos',
            'To save paintings to Photos, allow ArtifyMe to add photos in Settings.',
            [
              { text: 'Not now', style: 'cancel' },
              { text: 'Open Settings', onPress: () => Linking.openSettings() },
            ],
          );
        }
        return saved;
      } catch (error) {
        alertError('Couldn’t save this painting', error);
        return false;
      }
    },

    redraw: (id: string) => router.push({ pathname: '/studio', params: { artwork: id } }),

    confirmDelete: (artwork: { id: string; title: string }, onDeleted?: () => void) =>
      showAlert(`Delete "${artwork.title}"?`, 'The drawing and its painting are deleted for good.', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            haptic('delete');
            deletion.mutate(artwork.id, {
              onSuccess: onDeleted,
              onError: (error) => alertError('Couldn’t delete this drawing', error),
            });
          },
        },
      ]),

    deleting: deletion.isPending,
  };
}
