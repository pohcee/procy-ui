<template>
	<SettingsLayout>
		<!-- Preferences: General (theme first), Open sessions in, Terminal, Remote desktop. Saved as they are changed. -->
		<AppCard
			:title="t('Preferences')"
			:description="preferences.onServer ? t('Apply to you only, in every browser you use.') : t('Apply to you only.')"
		>
			<form
				class="flex flex-col gap-4"
				@submit.prevent
				@input.capture="noteGroup"
				@change.capture="noteGroup"
			>
				<PreferencesHeading
					:title="t('General')"
					:state="saveStatusOf('general')"
					:error="preferences.saveError"
					@retry="preferences.flush()"
				/>
				<fieldset class="flex flex-col gap-2">
					<legend class="st-label mb-2">
						{{ t('Theme') }}
					</legend>
					<div class="grid grid-cols-3 gap-2 sm:gap-2.5">
						<label
							v-for="option in themeOptions"
							:key="option.value"
							:class="[
								'flex cursor-pointer flex-col gap-2.5 rounded-xl border bg-app-surface-2 p-2 transition-colors sm:p-3',
								'has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-app-accent',
								preferences.theme === option.value
									? 'border-app-accent shadow-[0_0_0_1px_rgb(var(--app-accent))]'
									: 'border-app-border-strong hover:border-app-text-4',
							]"
						>
							<span
								aria-hidden="true"
								class="flex h-10 overflow-hidden rounded-lg border border-app-border sm:h-14"
							>
								<span
									v-for="(pane, index) in option.preview"
									:key="index"
									class="flex flex-1 flex-col gap-[5px] p-2"
									:style="{ background: pane.bg }"
								>
									<span
										class="h-1.5 w-3/5 rounded-full"
										:style="{ background: pane.line }"
									/>
									<span
										class="h-1.5 w-2/5 rounded-full"
										:style="{ background: pane.line }"
									/>
								</span>
							</span>
							<span class="flex items-center gap-2 text-sm font-medium text-app-text">
								<input
									:checked="preferences.theme === option.value"
									type="radio"
									name="theme"
									:value="option.value"
									class="h-4 w-4 shrink-0 accent-app-accent"
									@change="preferences.saveTheme(option.value)"
								>
								{{ option.label }}
							</span>
						</label>
					</div>
					<p class="st-help">
						{{ preferences.theme === 'auto'
							? t('System (default) follows your device’s light or dark setting and switches with it.')
							: preferences.onServer ? t('Overrides your device setting.') : t('Overrides your device setting in this browser.') }}
					</p>
				</fieldset>

				<div class="st-grid2">
					<div class="st-field">
						<label
							class="st-label"
							for="pref-language"
						>{{ t('Language') }}</label>
						<select
							id="pref-language"
							class="st-ctl"
							:value="preferences.languageChoice"
							aria-describedby="pref-language-help"
							@change="preferences.saveLanguage(parseLanguage(($event.target as HTMLSelectElement).value) ?? 'auto')"
						>
							<option value="auto">
								{{ t('Browser’s language') }}
							</option>
							<option
								v-for="l in LANGUAGES"
								:key="l.code"
								:value="l.code"
								:lang="l.code"
							>
								{{ l.name }}{{ l.beta ? ` (${t('beta')})` : '' }}
							</option>
						</select>
						<span
							id="pref-language-help"
							class="st-help"
						>{{ t('Emails from Procy use the language you choose here.') }}</span>
					</div>
					<div class="st-field">
						<label
							class="st-label"
							for="pref-history"
						>{{ t('Command history max entries') }}</label>
						<input
							id="pref-history"
							v-model="commandHistoryDraft"
							:class="['st-ctl', { 'st-invalid': commandHistoryInvalid }]"
							type="number"
							min="0"
							max="200"
							autocomplete="off"
							aria-describedby="pref-history-help"
							:aria-invalid="commandHistoryInvalid || undefined"
							@input="saveCommandHistory"
						>
						<span
							id="pref-history-help"
							:class="commandHistoryInvalid ? 'st-error' : 'st-help'"
						>{{ commandHistoryInvalid ? t('Enter a whole number from 0 to 200.') : '0 – 200' }}</span>
					</div>
				</div>

				<div
					v-if="appOffered"
					data-group="open-in"
					class="mt-2 flex flex-col gap-4"
				>
					<div>
						<PreferencesHeading
							:title="t('Open sessions in')"
							:state="saveStatusOf('open-in')"
						/>
						<p class="st-help mt-1">
							{{ t('What the main button of a device opens. The menu beside it has the other way. Kept in this browser only.') }}
							<template v-if="browserTerminal && openInChoices.some(c => c.kind === 'rdp' && !c.browser)">
								{{ t('Remote desktops in the browser aren’t switched on for this server yet.') }}
							</template>
						</p>
					</div>
					<div class="st-grid2">
						<div
							v-for="choice in openInChoices"
							:key="choice.kind"
							class="st-field"
						>
							<label
								class="st-label"
								:for="`pref-open-${choice.kind}`"
							>{{ choice.label }}</label>
							<select
								:id="`pref-open-${choice.kind}`"
								:value="methodFor(choice.kind)"
								class="st-ctl"
								:disabled="!choice.browser"
								@change="openSessionsIn[choice.kind].value = ($event.target as HTMLSelectElement).value"
							>
								<option
									v-if="choice.browser"
									value="browser"
								>
									{{ t('The browser') }}
								</option>
								<option value="app">
									{{ choice.kind === 'rdp' ? t('My own remote desktop app') : t('My own SSH app') }}
								</option>
							</select>
						</div>
					</div>
				</div>

				<div
					v-if="browserTerminal"
					data-group="terminal"
					class="mt-2 flex flex-col gap-4"
				>
					<PreferencesHeading
						:title="t('Terminal')"
						:state="saveStatusOf('terminal')"
						:error="preferences.saveError"
						@retry="preferences.flush()"
					/>
					<TerminalPreferences />
				</div>

				<div
					v-if="offersSshKeys"
					class="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1"
				>
					<h3 class="st-group-title">
						{{ t('SSH keys') }}
					</h3>
					<p class="flex items-center gap-1.5 text-sm text-app-text-2">
						<template v-if="sshKeyList">
							{{ keyCount(sshKeyList.length) }} ·
						</template>
						<button
							type="button"
							class="-my-2 min-h-11 rounded-lg font-medium text-app-link underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-app-accent"
							:aria-label="t('Manage SSH keys')"
							@click="showSshKeys()"
						>
							{{ t('Manage') }}
						</button>
					</p>
				</div>

				<div
					data-group="rdp"
					class="mt-2 flex flex-col gap-4"
				>
					<PreferencesHeading
						:title="t('Remote desktop')"
						:state="saveStatusOf('rdp')"
						:error="preferences.saveError"
						@retry="preferences.flush()"
					/>
					<DesktopPreferences :browser="remoteDesktop" />
				</div>

				<!-- Where the server has a terminal of its own, that replaces the extension. -->
				<div
					v-if="!browserTerminal"
					data-group="ssh"
					class="mt-2 flex flex-col gap-4"
				>
					<PreferencesHeading
						title="SSH"
						:state="saveStatusOf('ssh')"
					/>
					<div class="flex flex-col gap-1">
						<label class="flex min-h-[32px] cursor-pointer items-center gap-2.5 text-sm text-app-text">
							<input
								v-model="useSecureShellExtension"
								type="checkbox"
								true-value="true"
								false-value="false"
								class="st-check"
							>
							{{ t('Use Secure Shell Extension for Chrome') }}
						</label>
						<p class="st-help pl-[28px]">
							{{ t('Launch SSH connections directly in your browser.') }}
							<a
								href="https://chrome.google.com/webstore/detail/secure-shell-app/iodihamcpbpeioajjeobimgagajmlibd"
								class="text-app-link underline-offset-2 hover:underline"
								target="_blank"
								rel="noopener noreferrer"
							>{{ t('Requires the Secure Shell extension for Chrome.') }}</a>
						</p>
					</div>
				</div>
			</form>
		</AppCard>

		<SshKeysCard
			v-if="offersSshKeys"
			v-model:keys="sshKeyList"
			v-model:end-elsewhere="sshKeysEndElsewhere"
			v-model:passphrase-rule="sshKeysPassphrase"
			:other-organizations="otherOrganizations"
			:password-removable="removeOffer !== 'none'"
		/>

		<div class="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
			<!-- Profile -->
			<AppCard :title="t('Profile')">
				<template #actions>
					<AppButton
						variant="ghost"
						size="sm"
						@click="store.fetchProfile()"
					>
						<RotateCw
							class="h-4 w-4"
							aria-hidden="true"
						/>
						{{ t('Reload') }}
					</AppButton>
				</template>
				<form
					class="flex flex-col gap-4"
					@submit.prevent="handleSaveProfile"
				>
					<div class="st-field">
						<label
							class="st-label"
							for="profile-username"
						>{{ t('Username') }}</label>
						<input
							id="profile-username"
							:value="profile.username"
							class="st-ctl"
							type="text"
							readonly
							autocomplete="off"
							aria-describedby="profile-username-help"
						>
						<span
							id="profile-username-help"
							class="st-help"
						>{{ t('The username can’t be changed.') }}</span>
					</div>
					<div class="st-field">
						<label
							class="st-label"
							for="profile-sendto"
						>{{ t('Two-factor send to') }}</label>
						<input
							id="profile-sendto"
							v-model="twoFaSendTo"
							class="st-ctl"
							type="text"
							autocomplete="off"
						>
					</div>

					<p
						v-if="profile.has_password === false"
						class="st-help"
					>
						{{ t('You sign in with {providers}. You have no password.', { providers: ssoAll }) }}
					</p>
					<template v-else-if="showPasswordChange">
						<h3 class="mt-1 text-sm font-semibold text-app-text">
							{{ t('Change password') }}
						</h3>
						<div class="st-field">
							<label
								class="st-label"
								for="oldPassword"
							>{{ t('Current password') }}</label>
							<input
								id="oldPassword"
								v-model="oldPassword"
								class="st-ctl"
								type="password"
								autocomplete="current-password"
							>
						</div>
						<div class="st-field">
							<label
								class="st-label"
								for="newPassword"
							>{{ t('New password') }}</label>
							<input
								id="newPassword"
								v-model="newPassword"
								class="st-ctl"
								type="password"
								autocomplete="new-password"
							>
						</div>
						<div class="st-field">
							<label
								class="st-label"
								for="confirmPassword"
							>{{ t('Confirm new password') }}</label>
							<input
								id="confirmPassword"
								v-model="confirmPassword"
								:class="['st-ctl', { 'st-invalid': passwordMismatch }]"
								type="password"
								autocomplete="new-password"
								:aria-invalid="passwordMismatch || undefined"
							>
							<span
								v-if="passwordMismatch"
								class="st-error"
								role="alert"
							>{{ t('Passwords do not match') }}</span>
							<span
								v-else
								class="st-help"
							>{{ t('Leave the password fields empty to keep your current password.') }}</span>
						</div>
						<p
							v-if="wantsPasswordChange && keysWarning"
							class="rounded-[10px] border border-app-border bg-app-warn-bg p-3 text-[13px] text-app-warn"
							role="status"
						>
							{{ keysWarning }}
						</p>
					</template>
					<div>
						<AppButton
							type="submit"
							variant="secondary"
							:disabled="isSavingProfile || (wantsPasswordChange && (!oldPassword || !newPassword || newPassword !== confirmPassword))"
						>
							{{ t('Update profile') }}
						</AppButton>
					</div>
				</form>

				<!-- A password left over on an account that signs in with a provider (DELETE /me/password). -->
				<div
					v-if="removeOffer !== 'none'"
					id="remove-password"
					class="mt-5 flex scroll-mt-20 flex-col gap-3 border-t border-app-border-subtle pt-4"
				>
					<h3 class="text-sm font-semibold text-app-text">
						{{ t('Remove password') }}
					</h3>
					<p class="text-[13px] text-app-text-2">
						{{ t('You sign in with {providers}. A password is another way in that you don’t need.', { providers: ssoAll }) }}
						<template v-if="removeOffer === 'sign-in-first'">
							{{ t('To remove it, sign in with {providers} first: this session signed in with the password.', { providers: ssoAll }) }}
						</template>
					</p>
					<p
						v-if="removeError"
						role="alert"
						class="rounded-[10px] bg-app-danger-bg p-3 text-sm text-app-danger"
					>
						{{ removeError }}
					</p>
					<div>
						<AppButton
							v-if="removeOffer === 'ready'"
							variant="secondary"
							class="!text-app-danger"
							:disabled="removingPassword"
							@click="removeOpen = true"
						>
							{{ removingPassword ? t('Removing…') : t('Remove password') }}
						</AppButton>
						<AppButton
							v-else
							variant="secondary"
							@click="signInAgain"
						>
							{{ t('Sign out and sign in again') }}
						</AppButton>
					</div>
				</div>
				<Modal
					v-model="removeOpen"
					:title="t('Remove your password?')"
					:ok-text="t('Remove password')"
					:cancel-text="t('Cancel')"
					:show-cancel="true"
					@ok="removePassword"
				>
					<p class="text-sm text-app-text-2">
						{{ t('You then sign in with {providers} only, in all your organizations. Your other sessions are signed out; this one stays. SSH keys without a passphrase that were added while somebody else may have known your password are deleted. Keys with a passphrase stay.', { providers: ssoAll }) }}
					</p>
				</Modal>
			</AppCard>

			<!-- Two-factor authentication -->
			<AppCard :title="t('Two-factor authentication')">
				<div class="flex flex-col gap-4">
					<div
						v-if="totpUnavailable"
						class="flex items-start gap-3 rounded-[10px] border border-app-border bg-app-surface-2 p-3.5 text-[13px] text-app-text-2"
					>
						<Info
							class="mt-px h-[18px] w-[18px] shrink-0 text-app-text-3"
							aria-hidden="true"
						/>
						{{ t('Authenticator app 2FA is not enabled on this server.') }}
					</div>
					<template v-else-if="totpSetup">
						<p class="text-[13px] text-app-text-2">
							{{ t('Scan this QR code with your authenticator app. It will be required from your next login.') }}
						</p>
						<div class="self-start rounded-xl border border-app-border bg-white p-2.5">
							<img
								:src="totpSetup.qr"
								:alt="t('Authenticator app QR code')"
								class="block h-40 w-40"
							>
						</div>
						<div class="st-field">
							<span class="st-label">{{ t('Or enter this secret manually') }}</span>
							<code class="break-all rounded-[10px] border border-app-border bg-app-surface-2 px-3 py-2.5 font-mono text-[13px] text-app-text">{{ totpSetup.secret }}</code>
						</div>
						<div>
							<AppButton @click="totpSetup = null">
								{{ t('Done') }}
							</AppButton>
						</div>
					</template>
					<template v-else-if="totpEnrolled">
						<div class="flex items-start gap-3 rounded-[10px] border border-app-border bg-app-ok-bg p-3.5 text-[13px] text-app-text-2">
							<ShieldCheck
								class="mt-px h-[18px] w-[18px] shrink-0 text-app-ok"
								aria-hidden="true"
							/>
							<div>
								<strong class="font-semibold text-app-text">{{ t('Authenticator app linked.') }}</strong>
								{{ t('A code from your app is required at sign-in.') }}
							</div>
						</div>
						<div>
							<AppButton
								variant="secondary"
								class="!text-app-danger"
								@click="disableTotp"
							>
								{{ t('Disable authenticator app') }}
							</AppButton>
						</div>
					</template>
					<template v-else>
						<div class="flex items-start gap-3 rounded-[10px] border border-app-border bg-app-warn-row p-3.5 text-[13px] text-app-text-2">
							<ShieldAlert
								class="mt-px h-[18px] w-[18px] shrink-0 text-app-warn"
								aria-hidden="true"
							/>
							<div>
								<strong class="font-semibold text-app-text">{{ t('No authenticator app linked.') }}</strong>
								<template v-if="profile.two_fa_send_to">
									<AppRich :text="t('Codes are sent to {address} instead.')">
										<template #address>
											<span class="font-medium text-app-text">{{ profile.two_fa_send_to }}</span>
										</template>
									</AppRich>
								</template>
								<template v-else>
									{{ t('Link one for a second sign-in factor.') }}
								</template>
							</div>
						</div>
						<div>
							<AppButton
								variant="secondary"
								@click="enableTotp"
							>
								{{ t('Enable authenticator app') }}
							</AppButton>
						</div>
					</template>
				</div>
			</AppCard>
		</div>

		<!--
			Ways to sign in: the provider accounts that open this one Procy user (any of them works), which one this session
			used, and adding another (Postgres servers with [oidc]).
		-->
		<AppCard
			v-if="mySignIn || sessionMethod"
			:title="t('Ways to sign in')"
		>
			<div class="flex flex-col gap-4">
				<!-- Newer servers: each linked account, one per provider. -->
				<div
					v-if="mySignIn && myIdentities !== null"
					class="flex flex-col gap-2"
				>
					<p class="text-sm text-app-text-2">
						<AppRich :text="t('Use any of these accounts to sign in as {username}.')">
							<template #username>
								<span class="font-semibold text-app-text">{{ profile.username }}</span>
							</template>
						</AppRich>
						{{ t('Each one opens this same Procy user.') }}
					</p>
					<LinkedIdentities
						:identities="myIdentities"
						:current="profile.auth_method === 'oidc' ? (profile.auth_provider ?? '') : ''"
						:empty-text="t('None yet: an account is added the first time you sign in with {providers}.', { providers: ssoAll })"
					/>
					<p
						v-if="profile.auth_method === 'password'"
						class="text-[13px] text-app-text-3"
					>
						{{ t('This session signed in with a password.') }}
					</p>
					<!-- Newer servers: add an account of another configured provider (POST /me/oidc-connect). -->
					<div
						v-if="connectable.length"
						class="mt-1 flex flex-col gap-2"
					>
						<div class="flex flex-wrap gap-2">
							<AppButton
								v-for="p in connectable"
								:key="p.id"
								variant="secondary"
								:disabled="!!connectBusy"
								@click="startConnect(p)"
							>
								<ProviderLogo :type="p.type" />
								{{ connectBusy === p.id ? t('Opening…') : t('Add a {provider} account', { provider: providerName(p) }) }}
							</AppButton>
						</div>
						<p class="st-help">
							{{ t('Optional: another way to sign in as this same user, {username}.', { username: profile.username }) }}
						</p>
					</div>
					<div
						v-if="connectError"
						class="flex flex-col items-start gap-2 rounded-[10px] bg-app-danger-bg p-3 text-[13px] text-app-danger"
						role="alert"
					>
						<span>{{ connectError }}</span>
						<AppButton
							v-if="connectReauth"
							variant="secondary"
							size="sm"
							@click="signInAgain"
						>
							{{ t('Sign out and sign in again') }}
						</AppButton>
					</div>
				</div>
				<!-- Older servers: only whether an account is linked, and how this session signed in. -->
				<dl
					v-else
					class="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2"
				>
					<div v-if="sessionMethod">
						<dt class="st-label">
							{{ t('This session') }}
						</dt>
						<dd class="mt-1 text-app-text">
							{{ profile.auth_method === 'oidc' ? t('Signed in with {method}', { method: sessionMethod }) : t('Signed in with a password') }}
						</dd>
					</div>
					<div v-if="mySignIn">
						<dt class="st-label">
							{{ t('{provider} account', { provider: capitalize(shownProviderName(sso)) }) }}
						</dt>
						<dd class="mt-1 text-app-text">
							{{ profile.oidc_linked ? t('Linked') : t('Not linked yet: it is linked the first time you sign in with {providers}.', { providers: ssoAll }) }}
						</dd>
					</div>
				</dl>
				<p
					v-if="systemOrg"
					class="rounded-[10px] bg-app-muted p-3 text-[13px] text-app-text-2"
					role="note"
				>
					{{ t('Platform operators sign in with {provider} only, with any account listed above. There is no password.', { provider: shownProviderName(sso) }) }}
				</p>
				<form
					v-else-if="mySignIn"
					class="flex flex-col gap-3"
					@submit.prevent="saveSignIn"
				>
					<fieldset class="flex flex-col gap-2">
						<legend class="st-label mb-2">
							{{ t('How you sign in') }}
						</legend>
						<label
							v-for="option in signInOptions"
							:key="option.value"
							:class="['flex min-h-[32px] items-center gap-2.5 text-sm', option.disabled ? 'cursor-not-allowed text-app-text-4' : 'cursor-pointer text-app-text']"
						>
							<input
								v-model="signInChoice"
								type="radio"
								name="sign-in"
								:value="option.value"
								:disabled="option.disabled"
								class="h-4 w-4 shrink-0 accent-app-accent"
							>
							{{ option.label }}
						</label>
						<p
							v-if="!profile.oidc_linked"
							class="st-help"
						>
							{{ severalProviders
								? t('“{option}” is available once one of these accounts is linked.', { option: signInLabel('oidc', sso) })
								: t('“{option}” is available once your {provider} account is linked.', { option: signInLabel('oidc', sso), provider: shownProviderName(sso) }) }}
						</p>
					</fieldset>
					<p
						v-if="signInError"
						role="alert"
						class="rounded-[10px] bg-app-danger-bg p-3 text-sm text-app-danger"
					>
						{{ signInError }}
					</p>
					<div>
						<AppButton
							type="submit"
							variant="secondary"
							:disabled="savingSignIn || signInChoice === mySignIn"
						>
							{{ t('Save sign-in method') }}
						</AppButton>
					</div>
				</form>
			</div>
		</AppCard>

		<EmailConfirmCard v-if="signup" />
	</SettingsLayout>
</template>

<script setup lang="ts">
import { storeToRefs } from 'pinia';
import { useLocalStorage, useTimeoutFn } from '@vueuse/core';
import { Info, RotateCw, ShieldAlert, ShieldCheck } from 'lucide-vue-next';
import Modal from '~/components/Modal.vue';
import AppRich from '~/components/app/AppRich.vue';
import EmailConfirmCard from '~/components/account/EmailConfirmCard.vue';
import LinkedIdentities from '~/components/users/LinkedIdentities.vue';
import ProviderLogo from '~/components/ProviderLogo.vue';
import PreferencesHeading from '~/components/settings/PreferencesHeading.vue';
import DesktopPreferences from '~/components/settings/DesktopPreferences.vue';
import SshKeysCard from '~/components/settings/SshKeysCard.vue';
import TerminalPreferences from '~/components/settings/TerminalPreferences.vue';
import { useOpenSessionsIn, useSessionMethods } from '~/composables/useOwnApp';
import { apiBaseUrl } from '~/utils/apiBase';
import { httpStatusOf } from '~/utils/apiStatus';
import {
	authMethodLabel, CONNECT_RETURN_TO, connectableProviders, connectStartFailure, connectStartHref, firstApiError, isSystemOrg,
	OWN_SIGN_IN_METHODS, parseSignIn, passwordAllowed, providerName, removePasswordOffer, signInLabel, type OidcIdentity, type OidcProviderEntry,
	type OwnSignInMethod,
	shownProviderName,
} from '~/utils/oidc';
import { keyCount, OPTIONAL_PASSPHRASE, passwordChangeWarning } from '~/utils/sshKeys';
import { LANGUAGES, parseLanguage, t } from '~/utils/i18n';
import type { PassphraseRule, SshKey } from '~/types';
import { parseCommandHistory, type SaveState, type ThemePreference } from '~/utils/preferences';

const store = useProfile();
const { profile } = storeToRefs(store);
const preferences = usePreferencesStore();
const { $api } = useNuxtApp();
const snackbar = useSnackbar();
const { signup, operator, browserTerminal, remoteDesktop, sshKeys } = useCapabilities();
const { current, orgs } = useMembership();

// ---- Sign-in method (GET /me → sign_in, auth_method, oidc_linked; PUT /me/sign-in) ----
const mySignIn = computed(() => parseSignIn(profile.value?.sign_in));
// The providers' names: "Google" when only Google is configured (older servers too), else "single sign-on".
const signInProviders = useSignInProviders();
const sso = computed(() => signInProviders.ssoName.value);
const ssoAll = computed(() => signInProviders.ssoNames.value);
const severalProviders = computed(() => signInProviders.providers.value.length > 1);
const capitalize = (v: string) => v.charAt(0).toUpperCase() + v.slice(1);
const sessionMethod = computed(() => authMethodLabel(profile.value?.auth_method, signInProviders.nameFor(profile.value?.auth_provider)));
const statusStore = useStatusStore();
/** GET /me/oidc-identities; null on older servers (only oidc_linked) and until loaded. */
const myIdentities = ref<OidcIdentity[] | null>(null);
watch(mySignIn, async (value) => {
	if (!value || value === 'service') return;
	// The status says whether the server lists identities: no request (and no 404) on an older one.
	await statusStore.ensureStatus();
	if (!statusStore.isEnabled('oidc_identities')) return;
	try {
		myIdentities.value = await $api.profile.oidcIdentities();
	}
	catch {
		myIdentities.value = null;
	}
}, { immediate: true });

// ---- Connecting another provider (POST /me/oidc-connect → the provider → /auth/oidc#connect=…) ----
const runtimeConfig = useRuntimeConfig();
/** False once an older server answered 404/405: it can't connect accounts. */
const connectSupported = ref(true);
const connectBusy = ref('');
const connectError = ref('');
/** The server wants a recent sign-in before connecting. */
const connectReauth = ref(false);
const connectable = computed(() => (connectSupported.value && myIdentities.value
	? connectableProviders(signInProviders.providers.value, myIdentities.value)
	: []));
const startConnect = async (p: OidcProviderEntry) => {
	if (connectBusy.value) return;
	connectBusy.value = p.id;
	connectError.value = '';
	connectReauth.value = false;
	try {
		const href = connectStartHref(apiBaseUrl(runtimeConfig.public.apiUrl), await $api.profile.oidcConnect(p.id, CONNECT_RETURN_TO));
		if (href) {
			window.location.assign(href);
			return;
		}
		connectError.value = t('Connecting your {provider} account didn’t work. Please try again later.', { provider: providerName(p) });
	}
	catch (e: unknown) {
		const failure = connectStartFailure(httpStatusOf(e), firstApiError(e).code, providerName(p));
		if (failure.kind === 'unsupported') connectSupported.value = false;
		else connectError.value = failure.message;
		connectReauth.value = failure.kind === 'reauth';
	}
	finally {
		connectBusy.value = '';
	}
};
const signInAgain = async () => {
	await useTokenStore().logOut();
	await navigateTo(`/auth?next=${encodeURIComponent(CONNECT_RETURN_TO)}`);
};
const systemOrg = computed(() => isSystemOrg(current.value?.id, operator.value));
/** No password change for accounts that sign in with a provider only, and platform operators. */
const showPasswordChange = computed(() => passwordAllowed({ signIn: mySignIn.value, systemOrg: systemOrg.value }));
const signInChoice = ref<OwnSignInMethod>('both');
watch(mySignIn, (value) => {
	if (value && value !== 'service') signInChoice.value = value;
}, { immediate: true });
const signInOptions = computed(() => OWN_SIGN_IN_METHODS.map(value => ({
	value,
	label: signInLabel(value, sso.value),
	disabled: value === 'oidc' && !profile.value?.oidc_linked,
})));
const savingSignIn = ref(false);
const signInError = ref('');
const saveSignIn = async () => {
	savingSignIn.value = true;
	signInError.value = '';
	try {
		await $api.profile.setSignIn(signInChoice.value);
		snackbar.add({ type: 'success', text: t('Sign-in method saved: {method}', { method: signInLabel(signInChoice.value, sso.value) }) });
		await store.fetchProfile();
	}
	catch (e) {
		signInError.value = t('Couldn\'t change how you sign in: {error}', { error: apiErrorMessage(e) });
	}
	finally {
		savingSignIn.value = false;
	}
};

// ---- Removing a leftover password (GET /me → has_password; DELETE /me/password) ----
/** False once an older server answered 404/405. */
const removeSupported = ref(true);
const removeOffer = computed(() => {
	if (!removeSupported.value) return 'none';
	return removePasswordOffer({
		hasPassword: profile.value?.has_password,
		linked: !!profile.value?.oidc_linked || !!myIdentities.value?.length,
		authMethod: profile.value?.auth_method,
	});
});
const removeOpen = ref(false);
const removingPassword = ref(false);
const removeError = ref('');
const removePassword = async () => {
	removeOpen.value = false;
	if (removingPassword.value) return;
	removingPassword.value = true;
	removeError.value = '';
	try {
		await $api.profile.removePassword();
		snackbar.add({ type: 'success', text: t('Password removed') });
		oldPassword.value = '';
		newPassword.value = '';
		confirmPassword.value = '';
		await Promise.all([store.fetchProfile(), reloadSshKeys()]);
	}
	catch (e) {
		const status = httpStatusOf(e);
		if (status === 404 || status === 405) {
			removeSupported.value = false;
			snackbar.add({ type: 'error', text: t('This server can’t remove passwords yet.') });
		}
		else removeError.value = t('Couldn’t remove your password: {error}', { error: apiErrorMessage(e) });
	}
	finally {
		removingPassword.value = false;
	}
};

// Mini previews of each theme (fixed colours: they depict the themes themselves).
const LIGHT = { bg: '#F5F6F8', line: '#D5DAE1' };
const DARK = { bg: '#0B0F14', line: '#2E3947' };
const themeOptions = computed((): { value: ThemePreference; label: string; preview: typeof LIGHT[] }[] => [
	{ value: 'auto', label: t('System'), preview: [LIGHT, DARK] },
	{ value: 'light', label: t('Light'), preview: [LIGHT, { bg: '#FFFFFF', line: '#D5DAE1' }] },
	{ value: 'dark', label: t('Dark'), preview: [DARK, { bg: '#121821', line: '#2E3947' }] },
]);

// ---- The user's SSH keys ----
const offersSshKeys = computed(() => sshKeys.value && !systemOrg.value);
/** Loaded by the card, null until then. */
const sshKeyList = ref<SshKey[] | null>(null);
const sshKeysEndElsewhere = ref(0);
const sshKeysPassphrase = ref<PassphraseRule>(OPTIONAL_PASSPHRASE);
const otherOrganizations = computed(() => (orgs.value?.length ?? 0) > 1);
const keysWarning = computed(() => passwordChangeWarning(sshKeyList.value ?? [], sshKeysEndElsewhere.value));
const reloadSshKeys = async () => {
	const now = sshKeyList.value && await $api.sshKeys.overview().catch(() => null);
	if (now) ({ keys: sshKeyList.value, endElsewhere: sshKeysEndElsewhere.value, passphrase: sshKeysPassphrase.value } = now);
};
const showSshKeys = () => document.getElementById('ssh-keys')?.scrollIntoView({ behavior: 'smooth' });
// A link to them, such as the terminal's. The card only shows once the server has said that it has keys.
const route = useRoute();
watch(() => sshKeyList.value !== null, (loaded) => {
	if (loaded && route.hash === '#ssh-keys') nextTick(showSshKeys);
}, { once: true });

// ---- Preferences (stores/preferences.ts), saved as they are changed ----
// What was changed on another device since the page loaded.
onMounted(() => preferences.refresh());

// The field keeps what is typed, also while it isn't a usable number.
const commandHistoryDraft = ref<number | ''>(preferences.commandHistory);
const commandHistoryInvalid = computed(() => parseCommandHistory(commandHistoryDraft.value) === null);
watch(() => preferences.commandHistory, (value) => {
	commandHistoryDraft.value = value;
});
const saveCommandHistory = () => {
	const value = parseCommandHistory(commandHistoryDraft.value);
	if (value !== null) preferences.saveCommandHistory(value);
};

// For the user's own SSH client, kept in this browser.
const useSecureShellExtension = useLocalStorage('profile_use_secure_shell_extension', 'false');

// Where sessions open. A way the server doesn't offer is no choice.
const openSessionsIn = useOpenSessionsIn();
const { appOffered, offered, methodFor } = useSessionMethods();
const openInChoices = computed(() => [
	{ kind: 'ssh' as const, label: 'SSH', browser: offered('ssh').browser },
	{ kind: 'rdp' as const, label: t('Remote desktop'), browser: offered('rdp').browser },
]);

// "Saved" shows for a moment after each change. The fields kept in this browser are saved at once.
const SHOW_SAVED_MS = 2500;
const justSaved = ref(false);
const { start: hideSavedSoon } = useTimeoutFn(() => {
	justSaved.value = false;
}, SHOW_SAVED_MS, { immediate: false });
const showSaved = () => {
	justSaved.value = true;
	hideSavedSoon();
};
watch(() => preferences.saveState, state => state === 'saved' && showSaved());
watch([useSecureShellExtension, openSessionsIn.ssh, openSessionsIn.rdp], showSaved);
const saveStatus = computed<SaveState>(() => {
	if (preferences.saveState === 'error' || preferences.saveState === 'saving') return preferences.saveState;
	return justSaved.value ? 'saved' : 'idle';
});
// It shows at the group that was changed last, so it is in view on a phone too.
const changedGroup = ref('general');
const noteGroup = (event: Event) => {
	changedGroup.value = (event.target as HTMLElement).closest<HTMLElement>('[data-group]')?.dataset.group ?? 'general';
};
const saveStatusOf = (group: string): SaveState => (changedGroup.value === group ? saveStatus.value : 'idle');

const twoFaSendTo = ref('');
const oldPassword = ref('');
const newPassword = ref('');
const confirmPassword = ref('');
// A password change is requested as soon as any of the password fields is filled in.
const wantsPasswordChange = computed(() => !!(oldPassword.value || newPassword.value || confirmPassword.value));
const passwordMismatch = computed(() => !!confirmPassword.value && confirmPassword.value !== newPassword.value);
const isSavingProfile = ref(false);

watch(profile, (value) => {
	twoFaSendTo.value = value?.two_fa_send_to ?? '';
}, { immediate: true });

const handleSaveProfile = async () => {
	if (wantsPasswordChange.value && (!oldPassword.value || newPassword.value !== confirmPassword.value)) return;
	isSavingProfile.value = true;
	try {
		await $api.profile.updateProfile({
			username: profile.value.username,
			two_fa_send_to: twoFaSendTo.value,
			...(wantsPasswordChange.value ? { password: newPassword.value, old_password: oldPassword.value } : {}),
		});
		snackbar.add({ type: 'success', text: t('Profile updated') });
		oldPassword.value = '';
		newPassword.value = '';
		confirmPassword.value = '';
		await Promise.all([store.fetchProfile(), reloadSshKeys()]);
	}
	catch {
		snackbar.add({ type: 'error', text: t('Failed to update profile') });
	}
	finally {
		isSavingProfile.value = false;
	}
};

const totpEnrolled = ref(false);
const totpUnavailable = ref(false);
const totpSetup = ref<{ secret: string; qr: string } | null>(null);

const refreshTotpStatus = async () => {
	try {
		await $api.profile.getTotP();
		totpEnrolled.value = true;
		totpUnavailable.value = false;
	}
	catch (error: unknown) {
		if ((error as { response?: { status?: number } } | null)?.response?.status === 400) {
			totpUnavailable.value = true;
		}
		totpEnrolled.value = false;
	}
};

const enableTotp = async () => {
	try {
		totpSetup.value = await $api.profile.createTotP();
		totpEnrolled.value = true;
	}
	catch {
		snackbar.add({ type: 'error', text: t('Failed to generate authenticator secret') });
	}
};

const disableTotp = async () => {
	try {
		await $api.profile.deleteTotP();
		totpEnrolled.value = false;
		snackbar.add({ type: 'success', text: t('Authenticator app disabled') });
	}
	catch {
		snackbar.add({ type: 'error', text: t('Failed to disable authenticator app') });
	}
};

await store.fetchProfile();
await refreshTotpStatus();
</script>
