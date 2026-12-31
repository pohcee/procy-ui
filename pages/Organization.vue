<template>
	<SettingsLayout
		:heading="t('Organization')"
		:description="description"
	>
		<AppCard
			v-if="!available && !signIn && orgLanguage === null && !publicPorts.setting.value && !(isAdmin && directConnections)"
			flush
		>
			<OpEmpty
				:icon="Building2"
				:loading="!statusReady || signInLoading || !publicPorts.loaded.value"
				:title="statusReady && !signInLoading && publicPorts.loaded.value ? t('Not available') : t('Loading…')"
				:description="statusReady && !signInLoading && publicPorts.loaded.value ? t('Export and deletion are for administrators, on servers with self-service signup.') : undefined"
			/>
		</AppCard>

		<!-- Public ports: every member sees the setting, administrators change it (404 on older servers: hidden). -->
		<PublicPortsCard
			v-if="!operator"
			:is-admin="isAdmin"
		/>

		<!-- Recordings of terminals and remote desktops: every member sees the setting, administrators change it (capability session_recording). -->
		<RecordingsCard
			v-if="!operator"
			:is-admin="isAdmin"
		/>

		<!-- Direct connections: how people's connections go, and the application whose pages connect (administrators, capability direct_connections). -->
		<DirectCard v-if="!operator && isAdmin && directConnections" />

		<!-- Sign-in: whether members must sign in with a provider (servers with organizations; 404 standalone). -->
		<AppCard
			v-if="signIn"
			:title="t('Sign-in')"
			:description="t('How the members of this organization sign in.')"
		>
			<div class="flex flex-col gap-3">
				<div class="flex items-start justify-between gap-4">
					<div class="min-w-0">
						<p
							id="org-require-oidc-label"
							class="text-sm font-medium text-app-text"
						>
							{{ requireTitle }}
						</p>
						<p
							id="org-require-oidc-help"
							class="mt-0.5 text-[13px] text-app-text-3"
						>
							<template v-if="!signIn.oidcEnabled && !signIn.requireOidc">
								{{ !ssoNamed ? t('Single sign-on isn’t enabled on this server, so it can’t be required.') : t('{provider} sign-in isn’t enabled on this server, so it can’t be required.', { provider: ssoAccount }) }}
							</template>
							<template v-else-if="signIn.requireOidc">
								{{ !ssoNamed ? t('Members sign in with their single sign-on account only; passwords don’t work here.') : t('Members sign in with their {provider} account only; passwords don’t work here.', { provider: ssoAccount }) }}
							</template>
							<template v-else>
								{{ !ssoNamed ? t('Members can sign in with a password or with single sign-on, as each member’s sign-in setting allows.') : t('Members can sign in with a password or with {provider}, as each member’s sign-in setting allows.', { provider: ssoAccount }) }}
							</template>
						</p>
					</div>
					<button
						type="button"
						role="switch"
						:aria-checked="signIn.requireOidc"
						aria-labelledby="org-require-oidc-label"
						aria-describedby="org-require-oidc-help"
						:disabled="savingSignIn || (!signIn.oidcEnabled && !signIn.requireOidc)"
						:class="[
							'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent disabled:cursor-not-allowed disabled:opacity-50',
							signIn.requireOidc ? 'bg-app-accent' : 'bg-app-border-strong',
						]"
						@click="toggleRequireOidc"
					>
						<span
							:class="['inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform', signIn.requireOidc ? 'translate-x-[22px]' : 'translate-x-0.5']"
							aria-hidden="true"
						/>
					</button>
				</div>
				<p
					v-if="signInError"
					role="alert"
					class="rounded-[10px] bg-app-danger-bg p-3 text-sm text-app-danger"
				>
					{{ signInError }}
				</p>
			</div>
		</AppCard>
		<Modal
			v-model="confirmRequireOidc"
			:title="`${requireTitle}?`"
			:ok-text="requireTitle"
			:cancel-text="t('Cancel')"
			:show-cancel="true"
			@ok="saveRequireOidc(true)"
		>
			<p class="text-sm text-app-text-2">
				{{ !ssoNamed
					? t('Members with only a password will no longer be able to sign in. Their password sessions end, and they must sign in with the single sign-on account of their email address. API tokens keep working.')
					: t('Members with only a password will no longer be able to sign in. Their password sessions end, and they must sign in with the {provider} account of their email address. API tokens keep working.', { provider: ssoAccount }) }}
			</p>
		</Modal>

		<!-- Default language: for emails to members who chose none (administrators; 403/404: hidden). -->
		<AppCard
			v-if="orgLanguage !== null"
			:title="t('Default language')"
		>
			<div class="flex flex-col gap-3">
				<div class="st-field">
					<select
						id="org-language"
						class="st-ctl"
						:value="orgLanguage"
						:aria-label="t('Default language')"
						aria-describedby="org-language-help"
						:disabled="savingLanguage"
						@change="saveLanguage(($event.target as HTMLSelectElement).value)"
					>
						<option
							v-for="l in LANGUAGES"
							:key="l.code"
							:value="l.code === 'en' ? '' : l.code"
							:lang="l.code"
						>
							{{ l.name }}
						</option>
					</select>
					<span
						id="org-language-help"
						class="st-help"
					>{{ t('Emails to members who haven’t chosen a language use it.') }}</span>
				</div>
				<p
					v-if="languageError"
					role="alert"
					class="rounded-[10px] bg-app-danger-bg p-3 text-sm text-app-danger"
				>
					{{ languageError }}
				</p>
			</div>
		</AppCard>

		<template v-if="available">
			<!-- Export -->
			<AppCard
				:title="t('Export')"
				:description="t('Users and their groups, user groups, devices, device groups, stored tunnels, schedules and the script library, as JSON.')"
			>
				<div class="flex flex-col gap-3 text-sm text-app-text-2">
					<p>
						{{ t('No secrets are included: no passwords, two-factor secrets, API tokens, device credentials or vault values.') }}
						{{ t('The export is written to the platform’s audit log.') }}
					</p>
					<p
						v-if="exportError"
						role="alert"
						class="rounded-[10px] bg-app-danger-bg p-3 text-app-danger"
					>
						{{ exportError }}
					</p>
					<div>
						<AppButton
							variant="secondary"
							:disabled="exporting"
							@click="doExport"
						>
							<Download
								class="h-4 w-4"
								aria-hidden="true"
							/>
							{{ exporting ? t('Preparing…') : t('Download export') }}
						</AppButton>
					</div>
				</div>
			</AppCard>

			<!-- Deletion requested -->
			<section
				v-if="deletion"
				role="status"
				class="flex flex-col gap-3 rounded-xl border border-app-danger/40 bg-app-danger-bg p-5"
			>
				<h3 class="text-[15px] font-semibold text-app-text">
					{{ t('Deletion requested') }}
				</h3>
				<p class="text-sm text-app-text-2">
					<AppRich :text="t('{name} is suspended now and will be deleted on {date}.')">
						<template #name>
							<span class="font-medium text-app-text">{{ deletion.organizationName }}</span>
						</template>
						<template #date>
							<span class="font-medium text-app-text">{{ formatDay(deletion.deleteAfter) }}</span>
						</template>
					</AppRich>
					<template v-if="deletion.cancelLinksSent">
						{{ tn('Its administrator was emailed a link to cancel until then.', 'Its {n} administrators were emailed a link to cancel until then.', deletion.cancelLinksSent) }}
					</template>
					{{ t('Your session has ended.') }}
				</p>
				<div>
					<AppButton @click="signOut">
						{{ t('Sign out') }}
					</AppButton>
				</div>
			</section>

			<!-- Delete -->
			<section
				v-else
				aria-labelledby="org-delete-title"
				class="flex flex-col gap-4 rounded-xl border border-app-danger/40 bg-app-surface p-5"
			>
				<div>
					<h3
						id="org-delete-title"
						class="text-[15px] font-semibold text-app-danger"
					>
						<SectionToggle id="delete">
							{{ t('Delete this organization') }}
						</SectionToggle>
					</h3>
					<ul class="mt-2 flex list-disc flex-col gap-1 pl-5 text-sm text-app-text-2">
						<li>{{ t('It is suspended at once: nobody can sign in, and its devices stop connecting.') }}</li>
						<li>{{ t('Billing stops; a subscription is canceled.') }}</li>
						<li>{{ t('Every administrator with an email address gets a link to cancel within 30 days.') }}</li>
						<li>{{ t('After 30 days everything is deleted for good and the vault key is destroyed.') }} {{ t('The ID is never given out again.') }}</li>
					</ul>
					<p class="mt-2 text-[13px] text-app-text-3">
						{{ t('Download an export first if you want to keep the configuration.') }}
					</p>
				</div>
				<form
					class="flex flex-col gap-4"
					@submit.prevent="requestDeletion"
				>
					<OpField
						:label="t('Reason')"
						:hint="t('(optional)')"
						for-id="org-delete-reason"
					>
						<OpInput
							id="org-delete-reason"
							v-model="reason"
							maxlength="1000"
							:placeholder="t('What made you leave?')"
						/>
					</OpField>
					<OpField
						:label="orgId ? t('Type the organization ID “{id}” to confirm', { id: orgId }) : t('Type the organization ID to confirm')"
						for-id="org-delete-confirm"
						:help="orgId ? undefined : t('The ID is the short name in your sign-in link and the organization switcher.')"
					>
						<OpInput
							id="org-delete-confirm"
							v-model="typed"
							mono
							:placeholder="orgId || 'organization-id'"
							autocapitalize="none"
							spellcheck="false"
						/>
					</OpField>
					<p
						v-if="deleteError"
						role="alert"
						class="rounded-[10px] bg-app-danger-bg p-3 text-sm text-app-danger"
					>
						{{ deleteError }}
					</p>
					<div>
						<AppButton
							type="submit"
							class="!bg-app-danger hover:!bg-app-danger/90"
							:disabled="deleting || !confirmOk"
						>
							<Trash2
								class="h-4 w-4"
								aria-hidden="true"
							/>
							{{ deleting ? t('Requesting…') : t('Delete organization') }}
						</AppButton>
					</div>
				</form>
			</section>
		</template>
	</SettingsLayout>
</template>

<script setup lang="ts">
import SectionToggle from '~/components/app/SectionToggle.vue';
import { Building2, Download, Trash2 } from 'lucide-vue-next';
import OpEmpty from '~/components/operate/OpEmpty.vue';
import OpField from '~/components/operate/OpField.vue';
import OpInput from '~/components/operate/OpInput.vue';
import { formatDay } from '~/utils/billing';
import { downloadJson } from '~/utils/download';
import { exportFileName, type OrgDeletion } from '~/utils/signup';
import { requiredProviderNames, requiredProvidersNamed, requireOidcTitle, type OrgSignIn } from '~/utils/oidc';
import Modal from '~/components/Modal.vue';
import PublicPortsCard from '~/components/settings/PublicPortsCard.vue';
import DirectCard from '~/components/settings/DirectCard.vue';
import RecordingsCard from '~/components/settings/RecordingsCard.vue';
import { usePublicPorts } from '~/composables/usePublicPorts';
import { organizationDescription } from '~/utils/organizationPage';
import AppRich from '~/components/app/AppRich.vue';
import { LANGUAGES, parseLanguage, t, tn, type LanguageCode } from '~/utils/i18n';

useHead({ title: () => t('Organization') });

const { $api } = useNuxtApp();
const router = useRouter();
const statusStore = useStatusStore();
const tokenStore = useTokenStore();
const { signup, operator, sessionRecording, directConnections } = useCapabilities();
const description = computed(() => organizationDescription({ recordings: sessionRecording.value }));
const { isAdmin, profileReady } = useIsAdmin();
const { current } = useMembership();
const publicPorts = usePublicPorts();
void publicPorts.load();

const statusReady = computed(() => !!statusStore.status?.version && profileReady.value);
const available = computed(() => signup.value && isAdmin.value && !operator.value);
/** The organization's ID when the membership list knows it (servers with organizations). */
const orgId = computed(() => current.value?.id ?? '');

// ---- Sign-in (GET/PUT /organization/sign-in; null: no such setting on this server) ----
const signIn = ref<OrgSignIn | null>(null);
const signInLoading = ref(false);
const signInError = ref('');
const savingSignIn = ref(false);
const confirmRequireOidc = ref(false);
// The providers' names ("Google or Microsoft"): from the setting, else (older servers) the sign-in providers.
const signInProviders = useSignInProviders();
const requireTitle = computed(() => requireOidcTitle(signIn.value?.providers ?? [], signInProviders.providers.value));
const ssoAccount = computed(() => requiredProviderNames(signIn.value?.providers ?? [], signInProviders.providers.value));
/** Whether ssoAccount names providers (else it is "single sign-on"). */
const ssoNamed = computed(() => requiredProvidersNamed(signIn.value?.providers ?? [], signInProviders.providers.value));
let signInRequested = false;
watch([isAdmin, operator], async ([admin, op]) => {
	if (!admin || op || signInRequested) return;
	signInRequested = true;
	signInLoading.value = true;
	try {
		signIn.value = await $api.account.orgSignIn();
	}
	catch {
		signIn.value = null;
	}
	finally {
		signInLoading.value = false;
	}
}, { immediate: true });

// ---- Default language (GET/PUT /organization/language; null: not shown to this user or not on this server) ----
const orgLanguage = ref<LanguageCode | '' | null>(null);
const savingLanguage = ref(false);
const languageError = ref('');
let languageRequested = false;
watch([isAdmin, operator], async ([admin, op]) => {
	if (!admin || op || languageRequested) return;
	languageRequested = true;
	try {
		orgLanguage.value = await $api.account.orgLanguage();
	}
	catch {
		orgLanguage.value = null;
	}
}, { immediate: true });

const saveLanguage = async (value: string) => {
	const code = parseLanguage(value);
	const wanted = code && code !== 'en' ? code : '';
	const before = orgLanguage.value;
	orgLanguage.value = wanted;
	savingLanguage.value = true;
	languageError.value = '';
	try {
		orgLanguage.value = await $api.account.setOrgLanguage(wanted);
	}
	catch (e) {
		orgLanguage.value = before;
		languageError.value = t('Couldn\'t change the default language: {error}', { error: apiErrorMessage(e) });
	}
	finally {
		savingLanguage.value = false;
	}
};

const saveRequireOidc = async (value: boolean) => {
	confirmRequireOidc.value = false;
	savingSignIn.value = true;
	signInError.value = '';
	try {
		const updated = await $api.account.setOrgSignIn(value);
		// The answer may leave the providers out: keep those already known.
		signIn.value = updated && !updated.providers.length ? { ...updated, providers: signIn.value?.providers ?? [] } : updated;
	}
	catch (e) {
		signInError.value = t('Couldn\'t change the sign-in setting: {error}', { error: apiErrorMessage(e) });
	}
	finally {
		savingSignIn.value = false;
	}
};
// Turning it on locks out password-only members: confirm first. Turning it off needs no confirmation.
const toggleRequireOidc = () => {
	if (!signIn.value || savingSignIn.value) return;
	if (signIn.value.requireOidc) saveRequireOidc(false);
	else confirmRequireOidc.value = true;
};

const exporting = ref(false);
const exportError = ref('');
const doExport = async () => {
	if (exporting.value) return;
	exporting.value = true;
	exportError.value = '';
	try {
		const data = await $api.account.exportOrganization();
		const id = String((data as { organization?: { id?: unknown } } | null)?.organization?.id ?? orgId.value ?? '');
		downloadJson(data, exportFileName(id));
	}
	catch (e) {
		exportError.value = t('Couldn\'t export the organization: {error}', { error: apiErrorMessage(e) });
	}
	finally {
		exporting.value = false;
	}
};

const reason = ref('');
const typed = ref('');
const deleting = ref(false);
const deleteError = ref('');
const deletion = ref<OrgDeletion | null>(null);
const confirmOk = computed(() => (orgId.value ? typed.value.trim() === orgId.value : typed.value.trim().length > 0));

const requestDeletion = async () => {
	if (!confirmOk.value || deleting.value) return;
	deleting.value = true;
	deleteError.value = '';
	try {
		deletion.value = await $api.account.requestDeletion(typed.value.trim(), reason.value.trim() || undefined);
	}
	catch (e) {
		const status = httpStatusOf(e);
		if (status === 400) deleteError.value = t('That is not this organization’s ID.');
		else if (status === 409) deleteError.value = apiErrorTitle(e) || t('A deletion is pending already, or no administrator has an email address for the cancel link.');
		else deleteError.value = t('Couldn\'t request the deletion: {error}', { error: apiErrorMessage(e) });
	}
	finally {
		deleting.value = false;
	}
};

// The organization is suspended: the session no longer works.
const signOut = async () => {
	await tokenStore.logOut();
	await router.replace('/auth');
};
</script>
