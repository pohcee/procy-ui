<template>
	<!--
		What one device of a tunnel needs. Usually nothing: Procy sets the tunnel up on it. Else the lines for its config
		file, a restart, and its key to compare.
	-->
	<section
		:aria-labelledby="`${uid}-title`"
		class="flex min-w-0 flex-col gap-4 rounded-xl border border-app-border p-4"
	>
		<div class="flex flex-wrap items-start justify-between gap-3">
			<div class="min-w-0">
				<h3
					:id="`${uid}-title`"
					class="text-sm font-semibold text-app-text [overflow-wrap:anywhere]"
				>
					{{ title }}: <span class="font-mono">{{ name }}</span>
				</h3>
				<p class="mt-0.5 text-[13px] text-app-text-3">
					{{ role === 'entry' ? t('Listens for the machines on its network.') : t('Connects to the target.') }}
				</p>
				<div
					v-if="group && device.status"
					class="mt-1.5"
				>
					<DoorStatusPill
						:door="door"
						:device="device"
					/>
				</div>
			</div>
			<OpSegmented
				v-if="!os && (lines || keyShown || role === 'entry')"
				v-model="picked"
				size="sm"
				:label="t('System of {name}', { name })"
				:options="[{ value: 'linux', label: 'Linux' }, { value: 'windows', label: 'Windows' }]"
			/>
		</div>

		<div
			v-if="!lines"
			class="flex min-w-0 flex-col gap-4 text-[13px] text-app-text-2"
		>
			<p>{{ t('Procy sets the tunnel up here. There is nothing to add to the config.') }}</p>
			<div
				v-if="firewall"
				class="flex min-w-0 flex-col gap-2"
			>
				<p>{{ t('Let the allowed sources through the Windows firewall. Run this in PowerShell as administrator:') }}</p>
				<CommandLine
					:command="firewall"
					:label="t('the firewall command for {name}', { name })"
				/>
			</div>
		</div>
		<div
			v-else-if="!ready"
			class="flex min-w-0 flex-col gap-3 text-[13px]"
		>
			<p
				v-if="!missing.length"
				class="rounded-[10px] bg-app-warn-bg p-3 text-app-warn [overflow-wrap:anywhere]"
			>
				{{ t('Don’t use these lines yet: they aren’t complete. The complete lines show here once Procy knows the keys of the devices at the other end.') }}
			</p>
			<p
				v-else
				class="rounded-[10px] bg-app-warn-bg p-3 text-app-warn [overflow-wrap:anywhere]"
			>
				<AppRich
					:text="missing.length > 1
						? t('Don’t use these lines yet: the keys of {names} are missing. Each of them has to connect to Procy once with a Procy client of version {version} or newer. The complete lines then show here.')
						: t('Don’t use these lines yet: the key of {names} is missing. {name} has to connect to Procy once with a Procy client of version {version} or newer. The complete lines then show here.')"
				>
					<template #names>
						<span class="font-mono">{{ listNames(missing) }}</span>
					</template>
					<template #name>
						{{ listNames(missing) }}
					</template>
					<template #version>
						{{ FIRST_DOORS_CLIENT }}
					</template>
				</AppRich>
			</p>
			<ConfigLines
				incomplete
				:file="configPath(system)"
				:lines="config"
				:label="t('the config lines for {name}', { name })"
			/>
		</div>
		<ol
			v-else
			class="flex flex-col gap-4 text-[13px] text-app-text-2"
		>
			<li
				v-if="sectionNeeded"
				class="flex min-w-0 flex-col gap-2"
			>
				<p>
					<span class="font-semibold text-app-text">1.</span> <AppRich :text="t('Open the config file on {name} and look for a {section} section. If there is one, set {enabled} in it. If there is none, add one:')">
						<template #name>
							{{ name }}
						</template>
						<template #section>
							<code class="font-mono">[doors]</code>
						</template>
						<template #enabled>
							<code class="font-mono">enabled = true</code>
						</template>
					</AppRich>
				</p>
				<p class="text-app-text-3">
					{{ version
						? t('{name} has version {version} of the Procy client. From {first}, this step isn’t needed.', { name, version, first: ENABLED_BY_LINES_CLIENT })
						: t('From version {first} of the Procy client, this step isn’t needed.', { first: ENABLED_BY_LINES_CLIENT }) }}
				</p>
				<ConfigLines
					:file="configPath(system)"
					:lines="DOORS_SECTION"
					:label="t('the [doors] section for {name}', { name })"
				/>
				<p class="font-medium text-app-text">
					{{ t('The file may have only one [doors] section. With a second one, the Procy client doesn’t start.') }}
				</p>
			</li>
			<li class="flex min-w-0 flex-col gap-2">
				<p>
					<template v-if="sectionNeeded">
						<span class="font-semibold text-app-text">2.</span> {{ t('Add these lines under that section:') }}
					</template>
					<template v-else>
						<span class="font-semibold text-app-text">1.</span> {{ t('Add these lines at the end of the config file on {name}:', { name }) }}
					</template>
				</p>
				<ConfigLines
					:file="configPath(system)"
					:lines="config"
					:label="t('the config lines for {name}', { name })"
				/>
				<p
					v-if="role === 'exit'"
					class="text-app-text-3"
				>
					<AppRich
						:text="entries > 1
							? t('If the file already has a {exit} with this target, add the keys to its {keys} instead.')
							: t('If the file already has a {exit} with this target, add the key to its {keys} instead.')"
					>
						<template #exit>
							<code class="font-mono">[[doors.exit]]</code>
						</template>
						<template #keys>
							<code class="font-mono">entry_keys</code>
						</template>
					</AppRich>
				</p>
			</li>
			<li
				v-if="firewall"
				class="flex min-w-0 flex-col gap-2"
			>
				<p>
					<span class="font-semibold text-app-text">{{ sectionNeeded ? 3 : 2 }}.</span> {{ t('Let the allowed sources through the Windows firewall. Run this in PowerShell as administrator:') }}
				</p>
				<CommandLine
					:command="firewall"
					:label="t('the firewall command for {name}', { name })"
				/>
			</li>
			<li class="flex min-w-0 flex-col gap-2">
				<p>
					<span class="font-semibold text-app-text">{{ 2 + Number(sectionNeeded) + Number(!!firewall) }}.</span>
					{{ t('Restart the Procy client on {name}. Connections through this device end, and it reconnects by itself.', { name }) }}
					<template v-if="system === 'windows'">
						{{ t('In PowerShell as administrator:') }}
					</template>
				</p>
				<CommandLine
					v-if="restartCommand(system)"
					:command="restartCommand(system)"
					:label="t('the restart command for {name}', { name })"
				/>
			</li>
		</ol>

		<div
			v-if="keyShown"
			class="flex min-w-0 flex-col gap-2 border-t border-app-border-subtle pt-4 text-[13px] text-app-text-2"
		>
			<h4 class="font-semibold text-app-text">
				{{ t('Key of {name}', { name }) }}
			</h4>
			<p
				v-if="fingerprint"
				class="break-all font-mono text-app-text"
			>
				{{ fingerprint }}
			</p>
			<p v-else>
				{{ t('Not known yet. {name} has to connect to Procy once with a Procy client of version {version} or newer.', { name, version: FIRST_DOORS_CLIENT }) }}
			</p>
			<p>
				{{ system === 'windows' ? t('Check this on the device, in PowerShell as administrator:') : t('Check this on the device:') }}
			</p>
			<CommandLine
				:command="keyCommand(system)"
				:label="t('the command that prints the key of {name}', { name })"
			/>
		</div>
	</section>
</template>

<script setup lang="ts">
import AppRich from '~/components/app/AppRich.vue';
import CommandLine from '~/components/drives/CommandLine.vue';
import ConfigLines from '~/components/doors/ConfigLines.vue';
import DoorStatusPill from '~/components/doors/DoorStatusPill.vue';
import OpSegmented from '~/components/operate/OpSegmented.vue';
import {
	configPath, deviceLinesReady, devicesOf, DOORS_SECTION, ENABLED_BY_LINES_CLIENT, FIRST_DOORS_CLIENT, firewallCommand, isGroup, keyCommand, listNames,
	missingKeysFor, needsDoorsEnabled, needsLines, restartCommand, type Door, type DoorDevice, type OsKind,
} from '~/utils/doors';
import { t } from '~/utils/i18n';

/**
 * `device`: one of the door's devices. `os`: null when it isn't known; then the person picks it. `version`: of the
 * device's Procy client, '' when unknown.
 */
const props = defineProps<{ door: Door; device: DoorDevice; os: OsKind | null; version: string }>();

const uid = useId();
const picked = ref<'linux' | 'windows'>('linux');
const system = computed<OsKind>(() => props.os ?? picked.value);

const role = computed(() => props.device.role);
const group = computed(() => isGroup(props.door));
const entries = computed(() => props.door.entryIds.length);
const name = computed(() => props.device.name);
const title = computed(() => {
	const same = devicesOf(props.door, role.value);
	const n = same.indexOf(props.device) + 1;
	if (role.value === 'entry') return same.length > 1 ? t('Entry device {n}', { n }) : t('Entry device');
	return same.length > 1 ? t('Exit device {n}', { n }) : t('Exit device');
});
const lines = computed(() => needsLines(props.device));
/** The key is only compared by hand where a config has it. */
const keyShown = computed(() => props.door.devices.some(needsLines));
const missing = computed(() => missingKeysFor(props.door, props.device));
const config = computed(() => props.device.config.trimEnd());
const sectionNeeded = computed(() => needsDoorsEnabled(props.version));
const ready = computed(() => deviceLinesReady(props.door, props.device));
const fingerprint = computed(() => props.device.fingerprint);
const firewall = computed(() => (role.value === 'entry' && system.value === 'windows' ? firewallCommand(props.door) : ''));
</script>
