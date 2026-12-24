import { publicUrl, replaceImage } from './imageStore.js'

export const avatarUrl = path => publicUrl('avatars', path)

/** Replaces the photo of a staff member, blob = null removes it */
export const saveAvatar = (member, blob, persist) => replaceImage({
  bucket: 'avatars', folder: `${member.provider_id}/${member.id}`, oldPath: member.avatar_path, blob, persist,
})
