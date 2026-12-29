<template>
	<!--
		The operators' own pending invitations, through the operator API (servers with capability operator_members):
		GET /operator/invitations?organization=_system, resend and revoke.
	-->
	<AppCard
		v-if="list === null || list.length || loadError"
		flush
		title="Pending invitations"
		description="Accounts invited to become operators that haven't accepted yet."
	>
		<p
			v-if="loadError"
			class="px-4 py-6 text-sm text-app-danger"
			role="alert"
		>
			{{ loadError }}
		</p>
		<p
			v-else-if="list === null"
			class="px-4 py-6 text-center text-sm text-app-text-3"
		>
			Loading invitations…
		</p>
		<ul
			v-else
			v-list-scroll
			class="divide-y divide-app-border-subtle"
		>
			<li
				v-for="inv in list"
				:key="inv.username"
				class="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3"
			>
				<div class="min-w-0 flex-1">
					<p class="truncate text-sm font-medium text-app-text">
						{{ inv.username }}
					</p>
					<p class="mt-0.5 text-[13px] text-app-text-3">
						{{ invitedLine(inv) }}
					</p>
				</div>
				<div class="flex gap-2">
					<AppButton
						variant="secondary"
						size="sm"
						:disabled="busy === inv.username"
						@click="resend(inv)"
					>
						Resend
					</AppButton>
					<AppButton
						variant="secondary"
						size="sm"
						:disabled="busy === inv.username"
						@click="revoking = inv"
					>
						Revoke
					</AppButton>
				</div>
			</li>
		</ul>
		<Modal
			:model-value="!!revoking"
			title="Revoke the invitation?"
			ok-text="Revoke"
			cancel-text="Cancel"
			:show-cancel="true"
			@update:model-value="!$event && (revoking = null)"
			@ok="revoke"
		>
			<p class="text-sm text-app-text-2">
				<span class="font-semibold text-app-text">{{ revoking?.username }}</span> will no longer see the invitation and
				won't become an operator. You can add them again later.
			</p>
		</Modal>
	</AppCard>
</template>

<script setup lang="ts">
import Modal from '~/components/Modal.vue';
import { SYSTEM_ORG } from '~/utils/oidc';
import { invitedByLabel, type ConsoleInvitation } from '~/utils/operatorConsole';

const { $api } = useNuxtApp();
const snackbar = useSnackbar();

/** null: loading. */
const list = ref<ConsoleInvitation[] | null>(null);
const loadError = ref<string | null>(null);
const revoking = ref<ConsoleInvitation | null>(null);
const busy = ref('');

const load = async () => {
	loadError.value = null;
	try {
		list.value = await $api.operator.invitations(SYSTEM_ORG);
	}
	catch (e) {
		list.value = [];
		loadError.value = `Couldn't load the pending invitations: ${apiErrorMessage(e)}`;
	}
};
onMounted(load);

const resend = async (inv: ConsoleInvitation) => {
	busy.value = inv.username;
	try {
		const renewed = await $api.operator.resendInvitation(SYSTEM_ORG, inv.username);
		snackbar.add({
			type: 'success',
			text: renewed?.notified ? `Emailed ${inv.username} the invitation again` : `Renewed the invitation of ${inv.username}; no email was sent, so let them know yourself`,
		});
		await load();
	}
	catch (e) {
		snackbar.add({ type: 'error', text: `Couldn't resend the invitation: ${apiErrorMessage(e)}` });
	}
	finally {
		busy.value = '';
	}
};

const revoke = async () => {
	const inv = revoking.value;
	revoking.value = null;
	if (!inv) return;
	try {
		await $api.operator.revokeInvitation(SYSTEM_ORG, inv.username);
		list.value = list.value?.filter(i => i.username !== inv.username) ?? [];
		snackbar.add({ type: 'success', text: `Revoked the invitation of ${inv.username}` });
	}
	catch (e) {
		snackbar.add({ type: 'error', text: `Couldn't revoke the invitation: ${apiErrorMessage(e)}` });
		await load();
	}
};

const dateFmt = new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
/** "Invited by alice (operator) on <date>". */
const invitedLine = (inv: ConsoleInvitation) => {
	const d = inv.createdAt ? new Date(inv.createdAt) : null;
	const date = d && !Number.isNaN(d.getTime()) ? dateFmt.format(d) : '';
	const by = inv.invitedBy ? `Invited by ${invitedByLabel(inv.invitedBy)}` : 'Invited';
	return date ? `${by} on ${date}` : by;
};

defineExpose({ reload: load });
</script>
