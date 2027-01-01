<!-- The tunnel from web pages to one device (?device=ID: a query, as the prerendered page takes no parameter). -->
<template>
	<new-page-wrapper>
		<AppPage>
			<template #header>
				<div class="min-w-0">
					<NuxtLink
						:to="TUNNELS_LIST"
						class="mb-2 inline-flex min-h-[32px] items-center gap-1 rounded text-[13px] font-medium text-app-link hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
					>
						<ChevronLeft
							class="h-4 w-4"
							aria-hidden="true"
						/>
						{{ t('All tunnels') }}
					</NuxtLink>
					<h1 class="flex flex-wrap items-center gap-2.5 text-2xl font-bold tracking-tight text-app-text sm:text-[28px] sm:leading-tight">
						{{ t('Tunnel from web pages') }} <BetaChip />
					</h1>
					<p class="mt-1.5 max-w-2xl text-sm text-app-text-3">
						{{ t('Pages of your organization’s web application exchange data with one program on a device, directly from the browser.') }}
					</p>
				</div>
			</template>
			<template #actions>
				<AppButton
					variant="secondary"
					:disabled="loading"
					:aria-label="t('Reload')"
					@click="load"
				>
					<RefreshCw
						:class="['h-4 w-4', loading ? 'animate-spin' : '']"
						aria-hidden="true"
					/>
					<span class="hidden sm:inline">{{ t('Reload') }}</span>
				</AppButton>
			</template>

			<div
				v-if="error"
				role="alert"
				class="rounded-xl bg-app-danger-bg p-4 text-sm text-app-danger"
			>
				{{ error }}
				<button
					type="button"
					class="font-semibold underline"
					@click="load"
				>
					{{ t('Try again') }}
				</button>
			</div>
			<AppCard
				v-if="forbidden || gone"
				flush
			>
				<OpEmpty
					:icon="forbidden ? Lock : AppWindow"
					:title="forbidden ? t('You can’t see this tunnel') : t('Tunnel not found')"
					:description="forbidden
						? t('Tunnels need the tunnels permission. Ask an administrator to add you to a user group that has it.')
						: t('It may have been deleted, or you can’t access its device.')"
				>
					<AppButton
						variant="secondary"
						:to="TUNNELS_LIST"
					>
						{{ t('All tunnels') }}
					</AppButton>
				</OpEmpty>
			</AppCard>
			<template v-else-if="web && device">
				<AppCard>
					<div class="flex flex-col gap-4">
						<div class="flex flex-wrap items-start justify-between gap-3">
							<h2 class="min-w-0 text-lg font-semibold text-app-text [overflow-wrap:anywhere]">
								{{ web.tunnel.name }}
							</h2>
							<div
								v-if="isAdmin"
								class="flex flex-wrap items-center gap-2"
							>
								<AppButton
									size="sm"
									:variant="web.tunnel.enabled ? 'secondary' : 'primary'"
									:disabled="busy"
									@click="toggle"
								>
									{{ web.tunnel.enabled ? t('Turn off') : t('Turn on') }}
								</AppButton>
								<AppButton
									size="sm"
									variant="secondary"
									:disabled="busy"
									@click="formOpen = true"
								>
									{{ t('Edit') }}
								</AppButton>
								<AppButton
									size="sm"
									variant="danger"
									:disabled="busy"
									@click="deleteOpen = true"
								>
									{{ t('Delete') }}
								</AppButton>
							</div>
						</div>

						<div
							role="status"
							class="flex flex-col items-start gap-1.5 text-[13px] text-app-text-2"
						>
							<DirectStatusPill :status="status" />
							<p
								v-if="status.detail"
								class="[overflow-wrap:anywhere]"
							>
								{{ status.detail }}
							</p>
							<p
								v-if="status.todo"
								class="[overflow-wrap:anywhere]"
							>
								{{ status.todo }}
								<NuxtLink
									v-if="web.tunnel.enabled && web.check.reason === 'no_keys' && isAdmin"
									to="/organization"
									class="font-medium text-app-link underline underline-offset-2"
								>{{ t('Organization') }}</NuxtLink>
							</p>
						</div>

						<dl class="grid grid-cols-1 gap-x-6 gap-y-3 border-t border-app-border-subtle pt-4 text-[13px] sm:grid-cols-[auto_minmax(0,1fr)]">
							<dt class="text-app-text-3">
								{{ t('Device') }}
							</dt>
							<dd class="min-w-0 text-app-text">
								<NuxtLink
									:to="`/dashboard/${web.clientId}`"
									class="font-mono font-medium [overflow-wrap:anywhere] hover:text-app-link hover:underline"
								>
									{{ web.clientName }}
								</NuxtLink>
							</dd>
							<dt class="text-app-text-3">
								{{ t('Port on the device') }}
							</dt>
							<dd class="min-w-0 text-app-text">
								<span class="font-mono">{{ web.tunnel.target }}</span>
								<span class="mt-0.5 block text-app-text-3">{{ t('Web pages reach this one port and nothing else on the device.') }}</span>
							</dd>
							<dt class="text-app-text-3">
								{{ t('Who may connect') }}
							</dt>
							<dd class="text-app-text">
								{{ t('Pages with a token from your application') }}
							</dd>
							<dt class="text-app-text-3">
								{{ t('How the data goes') }}
							</dt>
							<dd class="text-app-text">
								{{ pathLabel(web.tunnel.path) }}
								<span class="mt-0.5 block text-app-text-3">{{ web.tunnel.path === 'direct'
									? t('Encrypted from the browser to the device. Procy only brings the two together.')
									: t('Encrypted from the browser to the device either way: Procy can’t read it.') }}</span>
								<span
									v-if="web.tunnel.path !== 'direct' && web.supported && !web.relayable"
									class="mt-0.5 block text-app-warn"
								>{{ t('The Procy client on {name} is too old to go through Procy: until its update, only directly.', { name: web.clientName }) }}</span>
							</dd>
							<template v-if="web.tunnel.application">
								<dt class="text-app-text-3">
									{{ t('Set up by') }}
								</dt>
								<dd class="min-w-0 text-app-text [overflow-wrap:anywhere]">
									{{ t('The application {name}', { name: web.tunnel.application }) }}
									<span class="mt-0.5 block text-app-text-3">{{ t('It can change this tunnel by itself. Turn it off on the Organization page.') }}</span>
								</dd>
							</template>
							<dt class="text-app-text-3">
								{{ t('Open now') }}
							</dt>
							<dd class="text-app-text">
								{{ browsersText(web.browsers) }}
							</dd>
							<template v-if="web.programFile">
								<dt class="text-app-text-3">
									{{ t('File for the program') }}
								</dt>
								<dd class="min-w-0 text-app-text">
									<span class="font-mono [overflow-wrap:anywhere]">{{ web.programFile }}</span>
									<span class="mt-0.5 block text-app-text-3">{{ web.tunnel.programGroup
										? t('Has the secret with which Procy proves itself to the program. The group {group} may read it.', { group: web.tunnel.programGroup })
										: t('Has the secret with which Procy proves itself to the program.') }}</span>
								</dd>
							</template>
							<template v-if="web.updatedBy">
								<dt class="text-app-text-3">
									{{ t('Last change') }}
								</dt>
								<dd class="text-app-text [overflow-wrap:anywhere]">
									{{ t('by {owner} · {time}', { owner: web.updatedBy, time: relativeTime(web.updatedAt) }) }}
								</dd>
							</template>
						</dl>
						<p class="text-[13px]">
							<a
								:href="DIRECT_DOCS_URL"
								target="_blank"
								rel="noopener"
								class="font-medium text-app-link underline underline-offset-2"
							>{{ t('How to use it in your application') }}<span class="sr-only"> {{ t('(opens in a new tab)') }}</span></a>
						</p>
					</div>
				</AppCard>
				<DirectConnectionsCard
					:model-value="device"
					:can-change="isAdmin"
					@update:model-value="take"
				/>
			</template>
			<AppCard
				v-else-if="!error"
				flush
			>
				<OpEmpty
					loading
					:title="t('Loading the tunnel…')"
				/>
			</AppCard>
		</AppPage>

		<WebTunnelForm
			v-if="isAdmin"
			v-model="formOpen"
			:web="web"
			@saved="saved"
		/>
		<Modal
			v-model="turnOffOpen"
			:title="t('Turn off this tunnel?')"
			:ok-text="t('Turn off')"
			:cancel-text="t('Cancel')"
			show-cancel
			:ok-disabled="busy"
			@ok="setEnabled(false)"
		>
			<p class="text-sm text-app-text-2">
				{{ t('{name} has open connections. They end now, and nobody can connect until the tunnel is turned on again.', { name: web?.tunnel.name ?? '' }) }}
			</p>
		</Modal>
		<Modal
			v-model="deleteOpen"
			:title="t('Delete this tunnel?')"
			:ok-text="t('Delete tunnel')"
			:cancel-text="t('Cancel')"
			show-cancel
			:ok-disabled="busy"
			@ok="remove"
		>
			<p class="text-sm text-app-text-2">
				{{ t('{name} stops working and its open connections end. This can’t be undone.', { name: web?.tunnel.name ?? '' }) }}
			</p>
		</Modal>
	</new-page-wrapper>
</template>

<script setup lang="ts">
import { useDocumentVisibility, useIntervalFn } from '@vueuse/core';
import { AppWindow, ChevronLeft, Lock, RefreshCw } from 'lucide-vue-next';
import { relativeTime } from '~/components/device/deviceHelpers';
import DirectConnectionsCard from '~/components/direct/DirectConnectionsCard.vue';
import DirectStatusPill from '~/components/direct/DirectStatusPill.vue';
import WebTunnelForm from '~/components/direct/WebTunnelForm.vue';
import BetaChip from '~/components/doors/BetaChip.vue';
import Modal from '~/components/Modal.vue';
import OpEmpty from '~/components/operate/OpEmpty.vue';
import { httpStatusOf } from '~/utils/apiStatus';
import { browsersText, DIRECT_DOCS_URL, hasWebTunnel, pathLabel, webTunnelStatus, webTurned, type DirectDevice, type DirectDeviceInput } from '~/utils/direct';
import { t } from '~/utils/i18n';
import { firstQuery, TUNNELS_LIST, WEB_LIST } from '~/utils/tunnelList';

definePageMeta({
	key: route => `web-tunnel-${String(route.query.device)}`,
});
useHead({ title: () => t('Tunnel from web pages') });

const REFRESH_MS = 20_000;

const { $api } = useNuxtApp();
const id = firstQuery(useRoute().query.device);
const snackbar = useSnackbar();
const { isAdmin } = useIsAdmin();

const device = ref<DirectDevice | null>(null);
const web = computed(() => (device.value && hasWebTunnel(device.value) ? device.value : null));
const status = computed(() => webTunnelStatus(web.value!));
const forbidden = ref(false);
const missing = ref(!id);
const gone = computed(() => missing.value || (!!device.value && !web.value));
const error = ref('');
const loading = ref(false);
const busy = ref(false);
let seq = 0;

/** The answer of a change is newer than any load that is still on its way. */
const take = (d: DirectDevice) => {
	seq++;
	loading.value = false;
	device.value = d;
};
const load = async () => {
	if (!id) return;
	const mine = ++seq;
	loading.value = true;
	try {
		const answer = await $api.direct.get(id);
		if (mine !== seq) return;
		device.value = answer;
		error.value = '';
		forbidden.value = missing.value = false;
	}
	catch (e) {
		if (mine !== seq) return;
		const code = httpStatusOf(e);
		forbidden.value = code === 403;
		missing.value = code === 404;
		error.value = code === 403 || code === 404 ? '' : t('Couldn’t load the tunnel: {error}.', { error: apiErrorMessage(e).replace(/[.\s]+$/, '') });
	}
	finally {
		if (mine === seq) loading.value = false;
	}
};
void load();
const visibility = useDocumentVisibility();
useIntervalFn(() => {
	if (visibility.value === 'visible' && !loading.value && !busy.value && !forbidden.value && !gone.value) void load();
}, REFRESH_MS);

const formOpen = ref(false);
const turnOffOpen = ref(false);
const deleteOpen = ref(false);
const saved = (d: DirectDevice) => {
	take(d);
	snackbar.add({ type: 'success', text: t('Tunnel saved') });
};

/** Changes the device's tunnel; whether it worked. */
const change = async (input: (now: DirectDevice) => DirectDeviceInput | null, what: string): Promise<boolean> => {
	if (busy.value) return false;
	busy.value = true;
	try {
		// The whole tunnel is sent, so as it is now: somebody else may have changed it.
		const now = await $api.direct.get(id);
		const body = input(now);
		take(body ? await $api.direct.set(id, body) : now);
		return !!body;
	}
	catch (e) {
		snackbar.add({ type: 'error', text: `${what} ${apiErrorMessage(e)}` });
		return false;
	}
	finally {
		busy.value = false;
		turnOffOpen.value = deleteOpen.value = false;
	}
};
const setEnabled = async (enabled: boolean) => {
	const ok = await change(now => (hasWebTunnel(now) ? webTurned(now, enabled) : null), enabled ? t('Couldn’t turn the tunnel on.') : t('Couldn’t turn the tunnel off.'));
	if (ok) snackbar.add({ type: 'success', text: enabled ? t('Tunnel turned on') : t('Tunnel turned off') });
};
const toggle = () => {
	if (web.value?.tunnel.enabled && web.value.browsers) turnOffOpen.value = true;
	else if (web.value) void setEnabled(!web.value.tunnel.enabled);
};
const remove = async () => {
	if (!await change(() => ({ tunnel: null }), t('Couldn’t delete the tunnel.'))) return;
	snackbar.add({ type: 'success', text: t('Tunnel deleted') });
	await navigateTo(WEB_LIST);
};
</script>
