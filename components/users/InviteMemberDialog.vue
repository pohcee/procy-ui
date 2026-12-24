<template>
	<OpDialog
		:model-value="modelValue"
		:title="title"
		:description="outcome ? undefined : t('An existing account gets an invitation to accept; a new address gets an account with a one-time password.')"
		size="md"
		:as-form="!outcome"
		@update:model-value="!$event && close()"
		@submit="submit"
	>
		<!-- New account: its one-time password -->
		<OneTimePassword
			v-if="outcome?.kind === 'new-account'"
			v-model:copied="copied"
			:username="outcome.username"
			:password="outcome.password"
			:lost-hint="t('It can\'t be shown again; if it\'s lost, remove the member and invite them again.')"
		/>

		<!-- New account without a password (signs in with a provider): a member at once -->
		<div
			v-else-if="outcome && outcome.kind !== 'pending'"
			class="flex items-start gap-3 rounded-[10px] border border-app-border bg-app-blue-bg p-3.5 text-sm text-app-text"
			role="status"
		>
			<CircleCheck
				class="mt-px h-[18px] w-[18px] shrink-0 text-app-blue"
				aria-hidden="true"
			/>
			<span>
				<AppRich :text="t('{user} is a member now and signs in with {names}. There is no password.', { names: ssoNames })">
					<template #user>
						<span class="font-semibold">{{ outcome.username }}</span>
					</template>
				</AppRich>
			</span>
		</div>

		<!-- Existing account: waiting for its owner -->
		<div
			v-else-if="outcome?.kind === 'pending'"
			class="flex items-start gap-3 rounded-[10px] border border-app-border bg-app-blue-bg p-3.5 text-sm text-app-text"
			role="status"
		>
			<MailCheck
				class="mt-px h-[18px] w-[18px] shrink-0 text-app-blue"
				aria-hidden="true"
			/>
			<span>
				<AppRich :text="t('{user} already has an account. They become a member when they accept the invitation, which they see after signing in. Until then it is listed under pending invitations, where you can withdraw it.')">
					<template #user>
						<span class="font-semibold">{{ outcome.username }}</span>
					</template>
				</AppRich>
			</span>
		</div>

		<!-- The form -->
		<div
			v-else
			class="flex flex-col gap-4"
		>
			<OpField
				:label="t('Email or login')"
				for-id="invite-username"
				:error="touched ? loginError : null"
			>
				<OpInput
					id="invite-username"
					v-model="username"
					type="email"
					autocapitalize="none"
					spellcheck="false"
					:invalid="touched && !!loginError"
					@blur="touched = true"
				/>
			</OpField>
			<div class="st-field">
				<label
					class="st-label"
					for="invite-groups"
				>{{ t('Groups') }}</label>
				<div class="st-multiselect">
					<Multiselect
						id="invite-groups"
						v-model="picked"
						mode="tags"
						:placeholder="t('Select or type in …')"
						:hide-selected="false"
						:close-on-select="false"
						:create-option="true"
						:searchable="true"
						:options="groupOptions"
					/>
				</div>
				<span class="text-[13px] text-app-text-3">{{ t('Their permissions in this organization only.') }}</span>
			</div>
			<OpField
				:label="t('2FA delivery')"
				for-id="invite-2fa"
				:hint="t('(new accounts, when the server sends 2FA codes)')"
				:help="t('Email address or phone number the codes go to. An existing account keeps its own.')"
			>
				<OpInput
					id="invite-2fa"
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
				<AppButton @click="close">
					{{ outcome.kind === 'new-account' && !copied ? t('I have saved the password') : t('Done') }}
				</AppButton>
			</template>
			<template v-else>
				<AppButton
					variant="secondary"
					@click="close"
				>
					{{ t('Cancel') }}
				</AppButton>
				<div class="flex-1" />
				<AppButton
					type="submit"
					:disabled="saving"
				>
					{{ saving ? t('Inviting…') : t('Invite') }}
				</AppButton>
			</template>
		</template>
	</OpDialog>
</template>

<script setup lang="ts">
import Multiselect from '@vueform/multiselect';
import { CircleCheck, Mail, MailCheck } from 'lucide-vue-next';
import OpDialog from '~/components/operate/OpDialog.vue';
import OpField from '~/components/operate/OpField.vue';
import OpInput from '~/components/operate/OpInput.vue';
import OneTimePassword from '~/components/users/OneTimePassword.vue';
import type { UserGroup } from '~/types';
import { t } from '~/utils/i18n';
import { inviteEmailNote, inviteLoginError, type InviteOutcome } from '~/utils/membership';

const props = defineProps<{ modelValue: boolean; groups: UserGroup[] }>();
// "Google or Microsoft": never one provider for everyone (the person uses the one of their email address).
const { ssoNames } = useSignInProviders();
const emit = defineEmits<{
	(e: 'update:modelValue', open: boolean): void;
	(e: 'invited', outcome: InviteOutcome): void;
}>();

const { $api } = useNuxtApp();

const username = ref('');
const picked = ref<string[]>([]);
const twoFaSendTo = ref('');
const touched = ref(false);
const saving = ref(false);
const error = ref<string | null>(null);
// Held only while this dialog is open; cleared on close so the password isn't kept in memory.
const outcome = ref<InviteOutcome | null>(null);
const copied = ref(false);

const groupOptions = computed(() => props.groups.map(g => g.name));
const loginError = computed(() => inviteLoginError(username.value));
const title = computed(() => {
	if (outcome.value?.kind === 'new-account') return t('Account created');
	if (outcome.value?.kind === 'pending') return t('Invitation sent');
	if (outcome.value) return t('Member added');
	return t('Invite a member');
});

watch(() => props.modelValue, (open) => {
	if (!open) return;
	username.value = '';
	picked.value = [];
	twoFaSendTo.value = '';
	touched.value = false;
	error.value = null;
	outcome.value = null;
	copied.value = false;
});

const submit = async () => {
	touched.value = true;
	if (loginError.value || saving.value || outcome.value) return;
	saving.value = true;
	error.value = null;
	try {
		// emails are matched case-insensitively at sign-in with a provider: one spelling keeps accounts from doubling up
		const login = username.value.trim().includes('@') ? username.value.trim().toLowerCase() : username.value.trim();
		const res = await $api.membership.invite({
			username: login,
			groups: picked.value,
			...(twoFaSendTo.value.trim() ? { two_fa_send_to: twoFaSendTo.value.trim() } : {}),
		});
		outcome.value = res;
		emit('invited', res.kind === 'new-account' ? { ...res, password: '' } : res);
	}
	catch (e) {
		const status = httpStatusOf(e);
		error.value = status === 409
			? t('{user} is a member of this organization already.', { user: username.value.trim() })
			: t('Couldn\'t invite: {message}', { message: apiErrorMessage(e) });
	}
	finally {
		saving.value = false;
	}
};

const close = () => {
	outcome.value = null;
	copied.value = false;
	emit('update:modelValue', false);
};
</script>
