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
			</div>
			<p
				role="status"
				:class="message ? ['rounded-[10px] p-3 text-[13px]', message.ok ? 'bg-app-ok-bg text-app-ok' : 'bg-app-warn-bg text-app-warn'] : 'sr-only'"
			>
				{{ message?.text }}
			</p>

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
import { AppWindow, Check, LoaderCircle, RefreshCw, X } from 'lucide-vue-next';
import { relativeTime } from '~/components/device/deviceHelpers';
import DirectStatusPill from '~/components/direct/DirectStatusPill.vue';
import ForwardedPortDialog from '~/components/direct/ForwardedPortDialog.vue';
import { checkText, DIRECT_DOCS_URL, forwardedText, networkText, type DirectDevice } from '~/utils/direct';
import { testDirect, testText } from '~/utils/directTest';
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
	message.value = null;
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
const test = async () => {
	const { clientId, clientName } = device.value;
	testing.value = true;
	message.value = null;
	try {
		const { stunServers } = await $api.direct.organization();
		const result = await testDirect(stunServers, offer => $api.direct.test(clientId, offer));
		message.value = { ok: result.ok, text: testText(result, clientName) };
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
