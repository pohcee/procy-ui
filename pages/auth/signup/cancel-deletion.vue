<!-- The link mailed to administrators when their organization's deletion was requested. -->
<template>
	<SignupLinkResult
		:state="state"
		:title="state === 'error' ? t('This link didn’t work') : t('Deletion canceled')"
		:working-text="t('Canceling the deletion…')"
	>
		<template v-if="state === 'error'">
			{{ error }}
		</template>
		<template v-else>
			<AppRich
				v-if="organization"
				:text="t('{organization} won’t be deleted and is back to how it was before the request. You can sign in again.')"
			>
				<template #organization>
					<span class="font-medium text-app-text">{{ organization }}</span>
				</template>
			</AppRich>
			<!-- Without a name: one sentence (the bold "Your organization" of before would split it). -->
			<template v-else>
				{{ t('Your organization won’t be deleted and is back to how it was before the request. You can sign in again.') }}
			</template>
		</template>
		<template #actions>
			<AppButton to="/auth">
				{{ t('Go to sign in') }}
			</AppButton>
		</template>
	</SignupLinkResult>
</template>

<script setup lang="ts">
import SignupLinkResult from '~/components/signup/SignupLinkResult.vue';
import { t } from '~/utils/i18n';
import { linkErrorMessage } from '~/utils/signup';

definePageMeta({ layout: 'auth' });
// The link's token must not leak to other sites.
useHead({ title: () => t('Cancel deletion'), meta: [{ name: 'referrer', content: 'no-referrer' }] });

const { $api } = useNuxtApp();
const route = useRoute();
const organization = ref('');
const error = ref('');
const done = ref(false);
const state = computed(() => (error.value ? 'error' : done.value ? 'done' : 'working'));

onMounted(async () => {
	const token = typeof route.query.token === 'string' ? route.query.token : '';
	if (!token) {
		error.value = t('This link has no token. Open the link from the email again.');
		return;
	}
	try {
		organization.value = (await $api.signup.cancelDeletion(token)).organization;
		done.value = true;
		history.replaceState(history.state, '', location.pathname);
	}
	catch (e) {
		error.value = linkErrorMessage(httpStatusOf(e), apiErrorTitle(e), 'cancel');
	}
});
</script>
