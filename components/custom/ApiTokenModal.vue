<template>
	<SettingsDialog
		v-model="isOpen"
		:title="createdToken ? t('Token created') : (isEditing ? t('Edit API token') : (owner ? t('New API token for {owner}', { owner }) : t('New API token')))"
		:submit-text="isEditing ? t('Update') : t('Create')"
		:submit-disabled="!name || isSaving"
		@submit="save"
		@close="close"
	>
		<template v-if="createdToken">
			<div class="flex items-start gap-3 rounded-[10px] border border-app-border bg-app-warn-row p-3.5 text-[13px] text-app-text-2">
				<TriangleAlert
					class="mt-px h-[18px] w-[18px] shrink-0 text-app-warn"
					aria-hidden="true"
				/>
				<div>
					<strong class="font-semibold text-app-text">{{ t('Copy this token now.') }}</strong>
					{{ t('You won’t be able to see it again.') }}<template v-if="owner">
						{{ ' ' }}<AppRich :text="t('Send it with basic authentication as {credentials}.')">
							<template #credentials>
								<code class="font-mono">{{ owner }}:&lt;token&gt;</code>
							</template>
						</AppRich>
					</template>
				</div>
			</div>
			<div class="st-field">
				<span class="st-label">{{ t('API token') }}</span>
				<div class="flex items-stretch gap-2">
					<code class="min-w-0 flex-1 break-all rounded-[10px] border border-app-border-strong bg-app-surface-2 px-3 py-2.5 font-mono text-[13px] leading-relaxed text-app-text">{{ createdToken }}</code>
					<AppButton
						variant="secondary"
						class="shrink-0 self-start"
						@click="copy(createdToken)"
					>
						<Check
							v-if="copied"
							class="h-4 w-4 text-app-ok"
							aria-hidden="true"
						/>
						<Copy
							v-else
							class="h-4 w-4"
							aria-hidden="true"
						/>
						{{ copied ? t('Copied') : t('Copy') }}
					</AppButton>
				</div>
			</div>
		</template>
		<template v-else>
			<div class="st-field">
				<label
					class="st-label"
					for="apiTokenName"
				>{{ t('Name') }}</label>
				<input
					id="apiTokenName"
					v-model="name"
					class="st-ctl"
					type="text"
					autocomplete="off"
					required
				>
			</div>
			<div
				v-if="!isEditing"
				class="st-field"
			>
				<label
					class="st-label"
					for="apiTokenScope"
				>{{ t('Scope') }}</label>
				<select
					id="apiTokenScope"
					v-model="scope"
					class="st-ctl"
				>
					<option value="read">
						{{ t('Read') }}
					</option>
					<option value="read+write">
						{{ t('Read + write') }}
					</option>
					<option value="clients-auth">
						{{ t('Clients auth (admin)') }}
					</option>
				</select>
			</div>
			<div class="st-field">
				<label
					class="st-label"
					for="apiTokenExpires"
				>{{ t('Expires at') }} <span class="font-normal text-app-text-3">{{ t('(optional)') }}</span></label>
				<input
					id="apiTokenExpires"
					v-model="expiresAt"
					class="st-ctl"
					type="date"
					autocomplete="off"
				>
			</div>
		</template>
		<template
			v-if="createdToken"
			#footer
		>
			<div class="flex-1" />
			<AppButton @click="close">
				{{ t('Done') }}
			</AppButton>
		</template>
	</SettingsDialog>
</template>

<script setup lang="ts">
import { useClipboard } from '@vueuse/core';
import { Check, Copy, TriangleAlert } from 'lucide-vue-next';
import type { APIToken, APITokenPayload } from '~/types';
import AppRich from '~/components/app/AppRich.vue';
import { t } from '~/utils/i18n';

const props = defineProps<{
	/** A service account whose tokens an administrator manages; unset: the signed-in user's own tokens. */
	owner?: string;
}>();
const emit = defineEmits(['saved']);

const { $api } = useNuxtApp();
const snackbar = useSnackbar();
const { copy, copied } = useClipboard();

const isOpen = ref(false);
const isSaving = ref(false);
const isEditing = ref(false);
const createdToken = ref<string | null>(null);

const name = ref('');
const scope = ref('read');
const expiresAt = ref('');
const editingPrefix = ref<string | null>(null);

const reset = () => {
	name.value = '';
	scope.value = 'read';
	expiresAt.value = '';
	editingPrefix.value = null;
	createdToken.value = null;
};

const openForCreate = () => {
	reset();
	isEditing.value = false;
	isOpen.value = true;
};

const openForEdit = (token: APIToken) => {
	reset();
	isEditing.value = true;
	editingPrefix.value = token.prefix;
	name.value = token.name;
	scope.value = token.scope;
	expiresAt.value = token.expires_at ? new Date(token.expires_at).toISOString().slice(0, 10) : '';
	isOpen.value = true;
};

const close = () => {
	isOpen.value = false;
	if (createdToken.value) {
		emit('saved');
	}
};

const save = async () => {
	if (!name.value) return;
	isSaving.value = true;
	try {
		const payload: APITokenPayload = {
			name: name.value,
			scope: scope.value,
			expires_at: (expiresAt.value ? new Date(expiresAt.value) : undefined) as Date,
		};
		if (editingPrefix.value) {
			payload.prefix = editingPrefix.value;
			if (props.owner) await $api.users.updateToken(props.owner, payload);
			else await $api.profile.update(payload);
			snackbar.add({ type: 'success', text: t('Token updated') });
			emit('saved');
			close();
		}
		else {
			const response = props.owner ? await $api.users.createToken(props.owner, payload) : await $api.profile.create(payload);
			createdToken.value = response.data.token ?? null;
			if (!createdToken.value) {
				emit('saved');
				close();
			}
		}
	}
	catch (e) {
		const message = apiErrorTitle(e);
		snackbar.add({ type: 'error', text: message ? t('Failed to save token: {error}', { error: message }) : t('Failed to save token') });
	}
	finally {
		isSaving.value = false;
	}
};

defineExpose({ openForCreate, openForEdit });
</script>
