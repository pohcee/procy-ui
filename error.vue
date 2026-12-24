<template>
	<div class="flex min-h-[100dvh] flex-col bg-app-bg font-sans text-app-text">
		<!-- Signed out: the public header, so the page leads back to the home page, sign-in and signup. -->
		<HomeHeader v-if="!signedIn" />
		<main class="flex flex-1 items-center justify-center px-4 py-12 sm:px-6">
			<div class="relative w-full max-w-3xl overflow-hidden rounded-[28px] bg-[#10161F] px-6 py-12 text-center text-white sm:px-12 sm:py-16">
				<div
					class="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_30%,rgba(37,99,235,0.42),transparent_65%)]"
					aria-hidden="true"
				/>
				<div class="relative flex flex-col items-center gap-6">
					<img
						src="/img/procy-raccoon.svg"
						alt=""
						width="139"
						height="160"
						class="block h-[140px] w-auto"
					>
					<div>
						<p class="font-mono text-sm font-medium text-[#93B8FF]">
							{{ error?.statusCode ?? t('Error') }}
						</p>
						<h1 class="mt-2 text-balance text-[30px] font-bold leading-tight tracking-[-0.022em] sm:text-[38px]">
							{{ heading }}
						</h1>
						<p class="mx-auto mt-3 max-w-md text-pretty text-[15px] leading-relaxed text-[#C2CAD6]">
							{{ detail }}
						</p>
					</div>
					<div class="flex flex-wrap justify-center gap-3">
						<AppButton @click="goHome">
							{{ signedIn ? t('Back to devices') : t('Go to the home page') }}
						</AppButton>
						<button
							v-if="!signedIn"
							type="button"
							class="inline-flex h-11 items-center justify-center rounded-[10px] border border-white/25 px-4 text-sm font-medium text-white transition-colors hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93B8FF]"
							@click="signIn"
						>
							{{ t('Sign in') }}
						</button>
					</div>
				</div>
			</div>
		</main>
	</div>
</template>

<script setup lang="ts">
import type { NuxtError } from '#app';
import HomeHeader from '~/components/home/HomeHeader.vue';
import { readAuthToken } from '~/utils/authToken';
import { homePath } from '~/utils/homePath';
import { language, t } from '~/utils/i18n';

const props = defineProps<{ error: NuxtError | null }>();

// error.vue renders instead of app.vue, so apply the user's theme here too.
useTheme();

const signedIn = ref(false);
onMounted(() => {
	signedIn.value = !!readAuthToken();
});

const notFound = computed(() => props.error?.statusCode === 404);
const heading = computed(() => (notFound.value ? t('Page not found') : t('Something went wrong')));
const detail = computed(() => (notFound.value
	? t('There’s no page at this address. It may have moved, or the link is out of date.')
	: (props.error?.message || t('An unexpected error occurred.'))));

useHead({ title: computed(() => heading.value) });

const goHome = () => clearError({ redirect: signedIn.value ? '/dashboard' : homePath(language()) });
const signIn = () => clearError({ redirect: '/auth' });
</script>
