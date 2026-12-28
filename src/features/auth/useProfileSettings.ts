import { useRef, type ChangeEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/hooks/use-toast';
import { authService, type UserProfile } from './api/authService';
import { useAuthStore } from './model/authStore';

type ProfileChanges = Pick<UserProfile, 'full_name' | 'phone' | 'address' | 'email_notifications'>;

export function useProfileSettings() {
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const client = useQueryClient();
  const user = useAuthStore((state) => state.user);

  async function syncProfile(updated: UserProfile) {
    if (!user || updated.id !== user.id || updated.tenant_id !== user.tenant_id) {
      throw new Error('Unexpected profile response');
    }
    useAuthStore.getState().setUser(updated);
    await Promise.all(['client-profile', 'clients'].map((key) => client.invalidateQueries({ queryKey: [key] })));
  }

  const profile = useMutation({
    mutationFn: async (changes: ProfileChanges) => {
      const response = await authService.updateProfile(changes);
      return response.user ?? response;
    },
    onSuccess: syncProfile,
  });

  const avatar = useMutation({
    mutationFn: async (file: File | null) => {
      if (!file) {
        const response = await authService.updateProfile({ avatar_url: null });
        const updated = response.user ?? response;
        if (updated.avatar_url !== null) throw new Error('The server did not confirm photo removal.');
        return updated;
      }
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
        throw new Error('Choose a PNG, JPEG or WebP image up to 5 MB.');
      }
      const response = await authService.uploadAvatar(file);
      if (!response.user?.avatar_url) throw new Error('The server did not confirm the uploaded photo.');
      return response.user;
    },
    onSuccess: async (updated) => {
      await syncProfile(updated);
      toast({ title: updated.avatar_url ? 'Photo updated' : 'Photo removed' });
    },
    onError: (error) => toast({ title: 'Photo update failed', description: error.message, variant: 'destructive' }),
  });

  const handleAvatarFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file && !avatar.isPending) avatar.mutate(file);
  };

  return {
    avatarInputRef, handleAvatarFile,
    handleRemoveAvatar: () => { if (!avatar.isPending) avatar.mutate(null); },
    uploadingAvatar: avatar.isPending,
    avatarPreview: user?.avatar_url,
    saveProfile: profile.mutateAsync,
    savingProfile: profile.isPending,
  };
}
