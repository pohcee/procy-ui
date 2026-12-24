<template>
	<form
		class="flex w-full flex-col gap-6 rounded-2xl border border-app-border bg-app-surface p-6 shadow-xs sm:p-8"
		novalidate
		@submit.prevent="login"
	>
		<div>
			<h1 class="text-2xl font-bold tracking-tight text-app-text">
				{{ t('Sign in') }}
			</h1>
			<p class="mt-1.5 text-sm text-app-text-3">
				{{ t('Use your Procy server account.') }}
			</p>
		</div>

		<!-- How long the session lasts: first, because it applies to both ways of signing in below. -->
		<div class="flex flex-col gap-1.5">
			<label
				for="rememberMe"
				class="text-[13px] font-medium text-app-text-2"
			>{{ t('Remember me for') }}</label>
			<div class="relative">
				<select
					id="rememberMe"
					v-model="user.remember_me"
					:aria-describedby="buttons.length > 0 ? 'rememberMeHint' : undefined"
					:class="[inputClass, 'cursor-pointer appearance-none pr-10']"
				>
					<option
						v-for="option in rememberMeOptions"
						:key="option.value"
						:value="option.value"
					>
						{{ option.label }}
					</option>
				</select>
				<ChevronDown
					class="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-app-text-3"
					aria-hidden="true"
				/>
			</div>
			<p
				v-if="buttons.length > 0"
				id="rememberMeHint"
				class="text-xs text-app-text-3"
			>
				{{ t('Applies to “{button}” and to signing in with your username and password.', { button: buttons.length === 1 ? shownButtonLabel(buttons[0]!.provider.buttonLabel) : signInWithText(buttons.map(b => b.provider)) }) }}
			</p>
		</div>

		<!--
			Sign in with a provider ([oidc] enabled), one button each: a full-page navigation to the server, which sends
			the browser to the provider. An older server has one (Google), shown as before.
		-->
		<div
			v-if="buttons.length > 0"
			class="flex flex-col gap-3"
		>
			<a
				v-for="b in buttons"
				:key="b.provider.id || 'default'"
				:href="b.href"
				:class="[
					'inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-[10px] border bg-app-surface px-4 text-sm font-semibold text-app-text transition-colors hover:bg-app-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent',
					oidcRequired ? 'border-app-accent ring-2 ring-app-accent/40' : 'border-app-border-strong',
				]"
				@click="rememberLifetime"
			>
				<ProviderLogo :type="b.provider.type" />
				{{ shownButtonLabel(b.provider.buttonLabel) }}
			</a>
			<div
				v-if="oidcRequired"
				class="flex items-start gap-2.5 rounded-[10px] border border-app-border bg-app-blue-bg p-3 text-sm text-app-text"
				role="alert"
			>
				<Info
					class="mt-px h-[18px] w-[18px] shrink-0 text-app-blue"
					aria-hidden="true"
				/>
				<span>{{ oidcRequiredMessage(buttons.map(b => b.provider)) }}</span>
			</div>
			<div
				class="flex items-center gap-3 text-xs font-medium uppercase tracking-[0.06em] text-app-text-4"
				aria-hidden="true"
			>
				<span class="h-px flex-1 bg-app-border" />
				{{ t('or') }}
				<span class="h-px flex-1 bg-app-border" />
			</div>
		</div>

		<div class="flex flex-col gap-4">
			<div class="flex flex-col gap-1.5">
				<label
					for="username"
					class="text-[13px] font-medium text-app-text-2"
				>{{ t('Username') }}</label>
				<input
					id="username"
					v-model="user.username"
					name="username"
					type="text"
					autocapitalize="none"
					spellcheck="false"
					autocomplete="username"
					required
					:class="inputClass"
				>
			</div>
			<div class="flex flex-col gap-1.5">
				<label
					for="password"
					class="text-[13px] font-medium text-app-text-2"
				>{{ t('Password') }}</label>
				<input
					id="password"
					v-model="user.password"
					name="password"
					type="password"
					autocomplete="current-password"
					required
					:class="inputClass"
				>
			</div>
		</div>

		<div
			v-if="errors.length > 0 && !(buttons.length > 0 && oidcRequired)"
			class="flex items-start gap-2.5 rounded-[10px] border border-app-border bg-app-danger-bg p-3 text-sm text-app-danger"
			role="alert"
		>
			<CircleAlert
				class="mt-px h-[18px] w-[18px] shrink-0"
				aria-hidden="true"
			/>
			<span class="block first-letter:uppercase">{{ errors[0] || t('Unauthorized') }}</span>
		</div>

		<button
			type="submit"
			:disabled="loading"
			class="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[10px] bg-app-accent px-4 text-sm font-semibold text-white transition-colors hover:bg-app-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent disabled:cursor-wait disabled:opacity-70"
		>
			<LoaderCircle
				v-if="loading"
				class="h-4 w-4 animate-spin"
				aria-hidden="true"
			/>
			<span
				v-if="loading"
				class="sr-only"
			>{{ t('Signing in…') }}</span>
			{{ t('Sign in') }}
		</button>

		<p
			v-if="signupOpen"
			class="-mt-2 text-center text-sm text-app-text-3"
		>
			{{ t('New to Procy?') }}
			<NuxtLink
				to="/signup"
				class="font-medium text-app-accent underline-offset-2 hover:underline"
			>{{ t('Create an organization') }}</NuxtLink>
		</p>
	</form>
</template>

<script lang="ts" setup>
import { computed, ref } from 'vue';
import { ChevronDown, CircleAlert, Info, LoaderCircle } from 'lucide-vue-next';
import ProviderLogo from '~/components/ProviderLogo.vue';
import type { ILoginInput } from '~/types';
import { t, tn } from '~/utils/i18n';
import { OIDC_LIFETIME_KEY, oidcRequiredMessage, shownButtonLabel, signInWithText, type OidcProviderEntry } from '~/utils/oidc';

const props = withDefaults(defineProps<{
	initialUsername?: string;
	/**
	 * The sign-in providers the server offers, each with where its button navigates (the server's login URL with
	 * `return_to`). Empty: username and password only.
	 */
	buttons?: { provider: OidcProviderEntry; href: string }[];
}>(), { initialUsername: undefined, buttons: () => [] });

const store = useTokenStore();
const { $api } = useNuxtApp();

const { errors, loading, oidcRequired } = storeToRefs(store);

const user = ref<ILoginInput>({
	username: props.initialUsername || 'admin',
	password: '',
	remember_me: '3600',
});
const rememberMeOptions = computed(() => [
	{ value: '3600', label: tn('{n} hour', '{n} hours', 1) },
	{ value: String(3600 * 24), label: tn('{n} hour', '{n} hours', 24) },
	{ value: String(3600 * 24 * 7), label: tn('{n} day', '{n} days', 7) },
	{ value: String(3600 * 24 * 14), label: tn('{n} day', '{n} days', 14) },
	{ value: String(3600 * 24 * 30), label: tn('{n} day', '{n} days', 30) },
]);
const inputClass = 'h-11 w-full rounded-[10px] border border-app-border-strong bg-app-surface-2 px-3 text-[15px] text-app-text placeholder:text-app-text-4 focus:border-app-accent focus:outline-hidden focus:ring-2 focus:ring-app-accent/25 sm:text-sm';

// Servers with self-service signup ([signup] enabled) get a link to it; others answer 404 and nothing changes.
const signupOpen = ref(false);
onMounted(async () => {
	try {
		signupOpen.value = !!(await $api.signup.config());
	}
	catch {
		signupOpen.value = false;
	}
});

// The "remember me" choice applies to signing in with a provider too: kept in this tab for /auth/oidc.
const rememberLifetime = () => {
	try {
		sessionStorage.setItem(OIDC_LIFETIME_KEY, user.value.remember_me);
	}
	catch {
		// No storage (private mode): the server's default lifetime then.
	}
};

const emit = defineEmits(['login']);
const login = async () => {
	const credentials: ILoginInput = {
		...user.value,
	};
	emit('login', credentials);
};
</script>
