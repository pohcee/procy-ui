<template>
	<!--
		Whether direct connections reach a device: the server's check, a test from this browser (administrators), and the
		UDP port that the site forwards to it. For tunnels from web pages, between devices and people's connections alike.
	-->
	<AppCard
		:title="t('Direct connections')"
		:description="t('Whether other devices, people’s computers and web pages can reach this device without the Procy server in between.')"
	>
		<div class="flex flex-col gap-4">
			<div class="flex flex-col items-start gap-1.5 text-[13px] text-app-text-2">
				<p
					v-if="device.outlook && device.outlook.reason !== 'not_checked' && device.connected && device.supported"
					class="flex items-start gap-1.5"
				>
					<component
						:is="LOOKS[device.outlook.state].icon"
						:class="['mt-0.5 h-3.5 w-3.5 shrink-0', LOOKS[device.outlook.state].class]"
						:stroke-width="2.2"
						aria-hidden="true"
					/>
					<span><span class="font-medium text-app-text">{{ stateLabel(device.outlook.state) }}.</span> {{ outlookDetails({ ...device.outlook, checkedAt: '' }, relativeTime).join(' ') }}</span>
				</p>
				<DirectStatusPill
					v-if="general && device.supported && device.connected"
					:status="status"
				/>
				<p
					v-if="general && status.detail"
					class="[overflow-wrap:anywhere]"
				>
					{{ status.detail }}
				</p>
				<p
					v-if="general && status.todo"
					class="[overflow-wrap:anywhere]"
				>
					{{ status.todo }}
				</p>
				<ul
					v-if="facts.length"
					class="mt-1 flex flex-col gap-1"
				>
					<li
						v-for="fact in facts"
						:key="fact.text"
						class="flex items-start gap-1.5"
					>
						<component
							:is="fact.ok ? Check : X"
							:class="['mt-0.5 h-3.5 w-3.5 shrink-0', fact.ok ? 'text-app-ok' : 'text-app-warn']"
							:stroke-width="2.4"
							aria-hidden="true"
						/>
						<span>{{ fact.text }}</span>
					</li>
				</ul>
				<p
					v-if="device.check.checkedAt"
					class="text-xs text-app-text-3"
				>
					{{ t('Checked {time}', { time: relativeTime(device.check.checkedAt) }) }}
				</p>
			</div>

			<div class="flex flex-wrap gap-2">
				<AppButton
					size="sm"
					variant="secondary"
					:disabled="checking || !device.connected"
					@click="check"
				>
					<RefreshCw
						:class="['h-4 w-4', checking ? 'animate-spin' : '']"
						aria-hidden="true"
					/>
					{{ checking ? t('Checking…') : t('Check now') }}
				</AppButton>
				<AppButton
					v-if="canChange"
					size="sm"
					variant="secondary"
					:disabled="testing || !device.connected || !device.supported"
					@click="test"
				>
					<LoaderCircle
						v-if="testing"
						class="h-4 w-4 animate-spin"
						aria-hidden="true"
					/>
					<AppWindow
						v-else
						class="h-4 w-4"
						aria-hidden="true"
					/>
					{{ testing ? t('Testing…') : t('Test from this browser') }}
				</AppButton>
				<AppButton
					v-if="canChange"
					size="sm"
					variant="secondary"
					:disabled="!!measuring || testing || !device.connected || !device.supported"
					@click="compare"
				>
					<LoaderCircle
						v-if="measuring"
						class="h-4 w-4 animate-spin"
						aria-hidden="true"
					/>
					<Gauge
						v-else
						class="h-4 w-4"
						aria-hidden="true"
					/>
					{{ measuring === 'direct' ? t('Measuring directly…') : measuring === 'relay' ? t('Measuring through Procy…') : t('Speed test') }}
				</AppButton>
			</div>
			<p
				role="status"
				:class="message ? ['rounded-[10px] p-3 text-[13px]', message.ok ? 'bg-app-ok-bg text-app-ok' : 'bg-app-warn-bg text-app-warn'] : 'sr-only'"
			>
				{{ message?.text }}
			</p>
			<div
				v-if="speeds"
				role="status"
				class="flex flex-col gap-2 rounded-[10px] border border-app-border bg-app-surface-2 p-3 text-[13px]"
			>
				<div v-list-scroll>
					<table class="w-full text-left">
						<caption class="sr-only">
							{{ t('Speed between this browser and {device}', { device: device.clientName }) }}
						</caption>
						<thead>
							<tr class="text-app-text-3">
								<td />
								<th
									scope="col"
									class="pb-1 pl-3 font-medium"
								>
									{{ t('From the device') }}
								</th>
								<th
									scope="col"
									class="pb-1 pl-3 font-medium"
								>
									{{ t('To the device') }}
								</th>
							</tr>
						</thead>
						<tbody>
							<tr
								v-for="row in speedRows"
								:key="row.label"
								class="align-top"
							>
								<th
									scope="row"
									class="py-1 font-medium text-app-text"
								>
									{{ row.label }}
								</th>
								<td
									v-for="(value, i) in row.values"
									:key="i"
									class="py-1 pl-3 tabular-nums text-app-text-2"
								>
									{{ value }}
								</td>
							</tr>
						</tbody>
					</table>
				</div>
				<p class="text-app-text-2">
					{{ comparisonText(speeds, device.clientName) }}
				</p>
				<p class="text-xs text-app-text-3">
					{{ t('Measured from this browser, a few seconds each way. Another network gives other speeds. At most 50 MB each way went through Procy and count as traffic.') }}
				</p>
			</div>

			<div class="flex flex-wrap items-center justify-between gap-3 border-t border-app-border-subtle pt-4 text-[13px]">
				<div class="min-w-0">
					<p class="font-medium text-app-text">
						{{ t('Forwarded UDP port') }}
					</p>
					<p class="mt-0.5 text-app-text-3 [overflow-wrap:anywhere]">
						{{ device.forwarded ? forwardedText(device.forwarded) : t('None. Only needed where the routers at both ends are too strict.') }}
						<a
							:href="`${DIRECT_DOCS_URL}#what-the-network-must-allow`"
							target="_blank"
							rel="noopener"
							class="font-medium text-app-link underline underline-offset-2"
						>{{ t('What the network must allow') }}<span class="sr-only"> {{ t('(opens in a new tab)') }}</span></a>
					</p>
				</div>
				<AppButton
					v-if="canChange"
					size="sm"
					variant="secondary"
					@click="portOpen = true"
				>
					{{ device.forwarded ? t('Change') : t('Set up') }}
				</AppButton>
			</div>
		</div>
		<ForwardedPortDialog
			v-if="canChange"
			v-model="portOpen"
			:device="device"
			@saved="saved"
		/>
	</AppCard>
</template>

<script setup lang="ts">
import { AppWindow, Check, Gauge, LoaderCircle, RefreshCw, X } from 'lucide-vue-next';
import { relativeTime } from '~/components/device/deviceHelpers';
import { LOOKS } from '~/components/direct/stateLooks';
import DirectStatusPill from '~/components/direct/DirectStatusPill.vue';
import ForwardedPortDialog from '~/components/direct/ForwardedPortDialog.vue';
import { checkText, DIRECT_DOCS_URL, forwardedText, networkText, outlookDetails, stateLabel, type DirectDevice } from '~/utils/direct';
import { socketBase } from '~/utils/apiBase';
import { compareSpeeds, comparisonText, speedText, testDirect, testText, type SpeedComparison, type SpeedOfWay } from '~/utils/directTest';
import { t } from '~/utils/i18n';

/** `general`: not about its tunnel from web pages, so what only that one needs isn't said. */
const props = defineProps<{ canChange: boolean; general?: boolean }>();
const device = defineModel<DirectDevice>({ required: true });

const { $api } = useNuxtApp();
const snackbar = useSnackbar();
const status = computed(() => (props.general ? networkText(device.value) : checkText(device.value)));
const facts = computed(() => {
	const { stun, samePort, portReached, program } = device.value.check;
	return [
		...(stun === null ? [] : [{ ok: stun, text: stun ? t('UDP to the internet works') : t('No answer over UDP from the internet') }]),
		...(samePort === null ? [] : [{ ok: samePort, text: samePort ? t('The router lets direct connections in') : t('The router is a strict one') }]),
		...(portReached === null ? [] : [{ ok: portReached, text: portReached ? t('The forwarded port is reached from outside') : t('The forwarded port isn’t reached from outside') }]),
		...(program === null || props.general ? [] : [{ ok: program, text: program ? t('The program takes connections') : t('The program doesn’t take connections') }]),
	];
});

const message = ref<{ ok: boolean; text: string } | null>(null);
const checking = ref(false);
const check = async () => {
	checking.value = true;
	message.value = speeds.value = null;
	try {
		device.value = { ...device.value, check: await $api.direct.check(device.value.clientId) };
	}
	catch (e) {
		message.value = { ok: false, text: t('Couldn’t check it: {reason}', { reason: apiErrorMessage(e) }) };
	}
	finally {
		checking.value = false;
	}
};

const testing = ref(false);
/** The server learns of a direct connection from the device a little later. */
const noteDirect = () => {
	const now = new Date().toISOString();
	device.value = { ...device.value, outlook: { state: 'works', reason: '', checkedAt: now, lastDirectAt: now } };
};
const config = useRuntimeConfig();
const measuring = ref<'direct' | 'relay' | ''>('');
const speeds = ref<SpeedComparison | null>(null);
const speedRows = computed(() => {
	const row = (label: string, s: SpeedOfWay | null | undefined) => ({ label, values: s?.ok ? [speedText(s.down), speedText(s.up)] : ['—', '—'] });
	return [row(t('Directly'), speeds.value?.direct), row(t('Through Procy'), speeds.value?.relay)];
});
const compare = async () => {
	const { clientId } = device.value;
	measuring.value = 'direct';
	message.value = null;
	speeds.value = null;
	try {
		const { stunServers } = await $api.direct.organization();
		speeds.value = await compareSpeeds({
			stun: stunServers, relayable: device.value.relayable, step: way => measuring.value = way,
			send: offers => $api.direct.test(clientId, ...offers),
			socket: () => new WebSocket(`${socketBase(config.public.apiUrl)}/api/v1/ws/clients/${encodeURIComponent(clientId)}/direct/test?access_token=${encodeURIComponent(readAuthToken() ?? '')}`),
		});
		if (speeds.value.direct.ok) noteDirect();
	}
	catch (e) {
		message.value = { ok: false, text: t('The test failed: {reason}', { reason: apiErrorMessage(e) }) };
	}
	finally {
		measuring.value = '';
	}
};
const test = async () => {
	const { clientId, clientName } = device.value;
	testing.value = true;
	message.value = speeds.value = null;
	try {
		const { stunServers } = await $api.direct.organization();
		const result = await testDirect(stunServers, offer => $api.direct.test(clientId, offer));
		message.value = { ok: result.ok, text: testText(result, clientName) };
		if (result.ok) noteDirect();
	}
	catch (e) {
		message.value = { ok: false, text: t('The test failed: {reason}', { reason: apiErrorMessage(e) }) };
	}
	finally {
		testing.value = false;
	}
};

const portOpen = ref(false);
const saved = (d: DirectDevice) => {
	device.value = d;
	snackbar.add({ type: 'success', text: d.forwarded ? t('Forwarded port saved') : t('Forwarded port removed') });
};
</script>
