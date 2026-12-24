<template>
	<OpDialog
		:model-value="!!org"
		:title="title"
		:description="outcome ? undefined : `They sign in with this address. An existing account, yours included, keeps its own sign-in.`"
		size="md"
		:as-form="!outcome"
		@update:model-value="!$event && close()"
		@submit="submit"
	>
		<!-- New account with a password (organizations that allow passwords): shown only this once -->
		<OneTimePassword
			v-if="outcome?.kind === 'new-account'"
			v-model:copied="copied"
			:organization="outcome.organization"
			:username="outcome.username"
			:password="outcome.password"
			lost-hint="It can't be shown again; if it's lost, create another administrator."
		/>

		<!-- Anything else: no password to hand over -->
		<div
			v-else-if="outcome"
			class="flex items-start gap-3 rounded-[10px] border border-app-border bg-app-blue-bg p-3.5 text-sm text-app-text"
			role="status"
		>
			<component
				:is="outcome.kind === 'pending' ? MailCheck : CircleCheck"
				class="mt-px h-[18px] w-[18px] shrink-0 text-app-blue"
				aria-hidden="true"
			/>
			<span v-if="outcome.kind === 'joined'">
				You are now an administrator of <span class="font-semibold">{{ orgName }}</span>. Open it below, or later from
				the organization menu at the bottom left. When you sign in, you choose which organization to open.
			</span>
			<span v-else-if="outcome.kind === 'no-password'">
				<span class="font-semibold">{{ outcome.username }}</span> is an administrator of
				<span class="font-semibold">{{ orgName }}</span> and can sign in with {{ ssoNames }} now. There is no password.
			</span>
			<span v-else>
				<span class="font-semibold">{{ outcome.username }}</span> already has an account. They become an administrator
				when they accept the invitation, which they see after signing in. Until then it is listed
				under pending invitations.
			</span>
		</div>

		<!-- The form -->
		<div
			v-else
			class="flex flex-col gap-4"
		>
			<OpField
				label="Email address"
				for-id="org-admin-email"
				:help="org?.require_oidc === true ? `The address of their ${ssoNames} account: this organization requires ${ssoSignInPhrase(ssoNames)}.` : `The address of their ${ssoNames} account, or any email address for password sign-in.`"
				:error="touched ? emailError : null"
			>
				<OpInput
					id="org-admin-email"
					v-model="email"
					type="email"
					autocomplete="off"
					autocapitalize="none"
					spellcheck="false"
					placeholder="name@example.com"
					:invalid="touched && !!emailError"
					@blur="touched = true"
				/>
			</OpField>
			<button
				v-if="me && !showMore"
				type="button"
				class="self-start text-[13px] font-medium text-app-blue hover:underline"
				@click="email = me"
			>
				Add myself ({{ me }})
			</button>
			<OpField
				label="Reason"
				for-id="org-admin-reason"
				hint="(optional)"
				help="Why access is needed, e.g. a ticket. The organization's administrators are emailed about this addition, with this reason."
				:error="touched ? reasonInvalid : null"
			>
				<OpInput
					id="org-admin-reason"
					v-model="reason"
					:maxlength="MAX_REASON"
					:invalid="touched && !!reasonInvalid"
				/>
			</OpField>
			<!-- Only where a new password account would get codes sent to it (see showAdminTwoFa) -->
			<button
				v-if="showTwoFa && !showMore"
				type="button"
				class="self-start text-[13px] text-app-text-3 hover:underline"
				@click="showMore = true"
			>
				Two-factor delivery…
			</button>
			<OpField
				v-else-if="showTwoFa"
				label="2FA delivery"
				for-id="org-admin-2fa"
				hint="(new password accounts, when the server sends 2FA codes)"
				help="Email address or phone number the codes go to."
			>
				<OpInput
					id="org-admin-2fa"
					v-model="twoFaSendTo"
					autocapitalize="none"
					spellcheck="false"
				/>
			</OpField>
			<p
				v-if="error"
				role="alert"
				class="rounded-[10px] bg-app-danger-bg p-3 text-sm text-app-danger"
			>
				{{ error }}
			</p>
		</div>

		<p
			v-if="outcome && error"
			role="alert"
			class="mt-3 rounded-[10px] bg-app-danger-bg p-3 text-sm text-app-danger"
		>
			{{ error }}
		</p>

		<p
			v-if="outcome && inviteEmailNote(outcome)"
			class="mt-3 flex items-center gap-2 text-[13px] text-app-text-2"
			role="status"
		>
			<Mail
				class="h-4 w-4 shrink-0 text-app-text-3"
				aria-hidden="true"
			/>
			{{ inviteEmailNote(outcome) }}
		</p>

		<template #footer>
			<template v-if="outcome">
				<div class="flex-1" />
				<AppButton
					v-if="outcome.kind === 'joined'"
					variant="secondary"
					:disabled="switching"
					@click="openOrg"
				>
					Open {{ orgName }}
				</AppButton>
				<AppButton @click="close">
					{{ outcome.kind === 'new-account' && !copied ? 'I have saved the password' : 'Done' }}
				</AppButton>
			</template>
			<template v-else>
				<AppButton
					variant="secondary"
					@click="close"
				>
					Cancel
				</AppButton>
				<div class="flex-1" />
				<AppButton
					type="submit"
					:disabled="saving"
				>
					{{ saving ? 'Adding…' : 'Add administrator' }}
				</AppButton>
			</template>
		</template>
	</OpDialog>
</template>

<script setup lang="ts">
import { CircleCheck, Mail, MailCheck } from 'lucide-vue-next';
import OpDialog from '~/components/operate/OpDialog.vue';
import OpField from '~/components/operate/OpField.vue';
import OpInput from '~/components/operate/OpInput.vue';
import OneTimePassword from '~/components/users/OneTimePassword.vue';
import type { Organization } from '~/repository/modules/operator';
import { ssoSignInPhrase } from '~/utils/oidc';
import { adminEmailError, inviteEmailNote, inviteOutcome, MAX_REASON, reasonError, sendsTwoFaCodes, showAdminTwoFa, type InviteOutcome } from '~/utils/membership';

const props = defineProps<{ org: Organization | null }>();
// "Google or Microsoft": never one provider for everyone.
const { ssoNames } = useSignInProviders();
const emit = defineEmits<{
	(e: 'close'): void;
	(e: 'created', outcome: InviteOutcome): void;
}>();

const { $api } = useNuxtApp();
const { profile } = storeToRefs(useProfile());
const membership = useMembership();
const statusStore = useStatusStore();

const email = ref('');
const twoFaSendTo = ref('');
const reason = ref('');
const showMore = ref(false);
const touched = ref(false);
const saving = ref(false);
const switching = ref(false);
const error = ref<string | null>(null);
// Held only while this dialog is open; cleared on close so a password isn't kept in memory.
const outcome = ref<InviteOutcome | null>(null);
const copied = ref(false);

const me = computed(() => profile.value?.username ?? '');
const orgName = computed(() => props.org?.name || props.org?.id || '');
const emailError = computed(() => adminEmailError(email.value));
const reasonInvalid = computed(() => reasonError(reason.value));
// A 2FA delivery address only matters for a new password account on a server that sends codes; a provider-only
// administrator never uses one.
const showTwoFa = computed(() => showAdminTwoFa({
	requireOidc: props.org?.require_oidc,
	twoFaOn: sendsTwoFaCodes(statusStore.status),
}));
const title = computed(() => {
	switch (outcome.value?.kind) {
		case 'new-account': return 'Administrator created';
		case 'no-password': return 'Administrator added';
		case 'joined': return `You administer ${orgName.value}`;
		case 'pending': return 'Invitation sent';
		default: return `Add an administrator to ${orgName.value}`;
	}
});

watch(() => props.org, (org) => {
	if (!org) return;
	email.value = '';
	twoFaSendTo.value = '';
	reason.value = '';
	showMore.value = false;
	touched.value = false;
	error.value = null;
	outcome.value = null;
	copied.value = false;
});

const submit = async () => {
	touched.value = true;
	if (!props.org || emailError.value || reasonInvalid.value || saving.value || outcome.value) return;
	saving.value = true;
	error.value = null;
	// Sign-in with a provider matches the address case-insensitively; one spelling keeps accounts from doubling up.
	const login = email.value.trim().toLowerCase();
	// Never sent while the field is hidden, even if something was typed before it went away.
	const sendTo = showTwoFa.value ? twoFaSendTo.value.trim() : '';
	// one line: the server refuses line breaks
	const why = reason.value.replace(/\s+/g, ' ').trim();
	try {
		const res = inviteOutcome(await $api.operator.addAdmin(props.org.id, {
			username: login,
			...(sendTo ? { two_fa_send_to: sendTo } : {}),
			...(why ? { reason: why } : {}),
		}), login);
		outcome.value = res;
		emit('created', res.kind === 'new-account' ? { ...res, password: '' } : res);
		if (res.kind === 'joined') membership.reload();
	}
	catch (e) {
		const status = httpStatusOf(e);
		error.value = status === 409
			? (apiErrorMessage(e).includes('member') ? `${login} is a member of ${orgName.value} already.` : 'The organization is suspended; reactivate it first.')
			: `Couldn't add the administrator: ${apiErrorMessage(e)}`;
	}
	finally {
		saving.value = false;
	}
};

const openOrg = async () => {
	if (!props.org) return;
	switching.value = true;
	try {
		await membership.switchTo(props.org.id);
	}
	catch (e) {
		error.value = `Couldn't open ${orgName.value}: ${apiErrorMessage(e)}`;
		switching.value = false;
	}
};

const close = () => {
	outcome.value = null;
	copied.value = false;
	emit('close');
};
</script>
