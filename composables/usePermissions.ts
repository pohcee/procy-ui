import type { Permissions } from '~/types';

/**
 * What the signed-in user may do, as the server decides it: through the permissions of their groups, or, where
 * the user store has no group permissions, administrators only. Nothing is allowed until the profile is loaded.
 */
export const usePermissions = () => {
	const { profile } = storeToRefs(useProfile());
	const { isAdmin, profileReady } = useIsAdmin();
	const can = (permission: keyof Permissions): boolean => (profile.value?.group_permissions_enabled
		? profile.value.effective_user_permissions?.[permission] === true
		: isAdmin.value);
	return { can, profileReady };
};
