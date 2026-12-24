<template>
	<!--
		Adds a platform operator through the operator API (POST /operator/organizations/_system/admins): an address only.
		Operators are always administrators of the operators' organization and sign in with single sign-on only where
		the server has it; an existing account gets an invitation it accepts.
	-->
	<OpDialog
		:model-value="modelValue"
		:title="title"
		:description="outcome ? undefined : 'Operators are administrators of this server, not of one organization.'"
		size="md"
		:as-form="!outcome"
		@update:model-value="!$event && close()"
		@submit="submit"
	>
		<!-- A server without single sign-on: a new account gets a one-time password -->
		<OneTimePassword
			v-if="outcome?.kind === 'new-account'"
			v-model:copied="copied"
			:username="outcome.username"
			:password="outcome.password"
			lost-hint="It can't be shown again; if it's lost, remove the operator and add them again."
		/>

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
			<span>{{ operatorAddedText(outcome, sso, pendingListed) }}</span>
		</div>

		<div
			v-else
			class="flex flex-col gap-4"
		>
			<div
				class="flex items-start gap-2.5 rounded-[10px] border border-app-warn/30 bg-app-warn-bg p-3 text-[13px] text-app-warn"
				role="note"
			>
				<ShieldAlert
					class="mt-px h-4 w-4 shrink-0"
					aria-hidden="true"
				/>
				<span>{{ OPERATOR_POWERS }} Add only people you trust with that.</span>
			</div>
			<OpField
				label="Email address"
				for-id="operator-email"
				:help="`The address they sign in with (${sso}). If it already has an account here, they get an invitation to accept.`"
				:error="touched ? emailError : null"
			>
				<OpInput
					id="operator-email"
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
			<label class="flex cursor-pointer items-start gap-2.5 text-sm text-app-text">
				<input
					v-model="understood"
					type="checkbox"
					class="mt-0.5 h-4 w-4 shrink-0 accent-app-accent"
				>
				<span>I understand that {{ email.trim() || 'this person' }} will be able to do all of this.</span>
			</label>
			<!-- Servers that email the operators say so (capability operator_change_emails); older ones keep the note after adding. -->
			<p
				v-if="operatorChangeEmails"
				class="flex items-start gap-2 text-[13px] text-app-text-2"
			>
				<Mail
					class="mt-px h-4 w-4 shrink-0 text-app-text-3"
					aria-hidden="true"
				/>
				<span>The other operators are emailed when you add or invite someone.</span>
			</p>
			<p
				v-if="error"
				role="alert"
				class="rounded-[10px] bg-app-danger-bg p-3 text-sm text-app-danger"
			>
				{{ error }}
			</p>
		</div>

		<p
			v-if="outcome"
			class="mt-3 flex items-start gap-2 text-[13px] text-app-text-2"
			role="status"
		>
			<Mail
				class="mt-px h-4 w-4 shrink-0 text-app-text-3"
				aria-hidden="true"
			/>
			<span>{{ inviteEmailNote(outcome) }} {{ operatorAuditNote(operatorChangeEmails) }}</span>
		</p>

		<template #footer>
			<template v-if="outcome">
				<div class="flex-1" />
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
					:disabled="saving || !understood"
				>
					{{ saving ? 'Adding…' : 'Add operator' }}
				</AppButton>
			</template>
		</template>
	</OpDialog>
</template>

<script setup lang="ts">
import { CircleCheck, Mail, MailCheck, ShieldAlert } from 'lucide-vue-next';
import OpDialog from '~/components/operate/OpDialog.vue';
import OpField from '~/components/operate/OpField.vue';
import OpInput from '~/components/operate/OpInput.vue';
import OneTimePassword from '~/components/users/OneTimePassword.vue';
import { SYSTEM_ORG } from '~/utils/oidc';
import { isUnconfirmedEmailError } from '~/utils/signup';
import {
	adminEmailError, inviteEmailNote, inviteOutcome, OPERATOR_POWERS, operatorAddedText, operatorAuditNote, type InviteOutcome,
} from '~/utils/membership';

const props = defineProps<{
	modelValue: boolean;
	/** The server lists the operators' invitations (capability operator_members). */
	pendingListed: boolean;
}>();
const emit = defineEmits<{
	(e: 'update:modelValue', open: boolean): void;
	(e: 'added', outcome: InviteOutcome): void;
}>();

const { $api } = useNuxtApp();
// One provider: its name; several: "single sign-on" (the API doesn't say which of them operators may use).
const { ssoName: sso } = useSignInProviders();
const { operatorChangeEmails } = useCapabilities();

const email = ref('');
const understood = ref(false);
const touched = ref(false);
const saving = ref(false);
const error = ref<string | null>(null);
// Held only while this dialog is open; cleared on close so a password isn't kept in memory.
const outcome = ref<InviteOutcome | null>(null);
const copied = ref(false);

const emailError = computed(() => adminEmailError(email.value));
const title = computed(() => {
	switch (outcome.value?.kind) {
		case 'pending': return 'Invitation sent';
		case undefined: return 'Add a platform operator';
		default: return 'Operator added';
	}
});

watch(() => props.modelValue, (open) => {
	if (!open) return;
	email.value = '';
	understood.value = false;
	touched.value = false;
	error.value = null;
	outcome.value = null;
	copied.value = false;
});

const submit = async () => {
	touched.value = true;
	if (emailError.value || !understood.value || saving.value || outcome.value) return;
	saving.value = true;
	error.value = null;
	// Sign-in with a provider matches the address case-insensitively; one spelling keeps accounts from doubling up.
	const login = email.value.trim().toLowerCase();
	try {
		const res = inviteOutcome(await $api.operator.addAdmin(SYSTEM_ORG, { username: login }), login);
		outcome.value = res;
		emit('added', res.kind === 'new-account' ? { ...res, password: '' } : res);
	}
	catch (e) {
		if (httpStatusOf(e) === 409) error.value = `${login} is an operator already, or has an invitation waiting.`;
		// an account made by an administrator, never signed in: its owner proves the address by signing in once
		else if (isUnconfirmedEmailError(apiErrorMessage(e))) error.value = `${login} hasn't confirmed their address yet. Ask them to sign in once with this address, then add them again.`;
		else error.value = `Couldn't add the operator: ${apiErrorMessage(e)}`;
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
