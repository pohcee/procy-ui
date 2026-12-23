<template>
	<!-- What one device of a tunnel needs: the lines for its config file, a restart, and its key to compare. -->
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
					{{ role === 'entry' ? 'Listens for the machines on its network.' : 'Connects to the target.' }}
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
				v-if="!os"
				v-model="picked"
				size="sm"
				:label="`System of ${name}`"
				:options="[{ value: 'linux', label: 'Linux' }, { value: 'windows', label: 'Windows' }]"
			/>
		</div>

		<div
			v-if="!ready"
			class="flex min-w-0 flex-col gap-3 text-[13px]"
		>
			<p
				v-if="!missing.length"
				class="rounded-[10px] bg-app-warn-bg p-3 text-app-warn [overflow-wrap:anywhere]"
			>
				Don’t use these lines yet: they aren’t complete. The complete lines show here once Procy knows the keys of the devices at the other end.
			</p>
			<p
				v-else
				class="rounded-[10px] bg-app-warn-bg p-3 text-app-warn [overflow-wrap:anywhere]"
			>
				Don’t use these lines yet: {{ missing.length > 1 ? 'the keys of' : 'the key of' }} <span class="font-mono">{{ listNames(missing) }}</span>
				{{ missing.length > 1 ? 'are' : 'is' }} missing. {{ missing.length > 1 ? 'Each of them has' : `${listNames(missing)} has` }} to connect to
				Procy once with a Procy client of version {{ FIRST_DOORS_CLIENT }} or newer. The complete lines then show here.
			</p>
			<ConfigLines
				incomplete
				:file="configPath(system)"
				:lines="config"
				:label="`the config lines for ${name}`"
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
					<span class="font-semibold text-app-text">1.</span> Open the config file on {{ name }} and look for a
					<code class="font-mono">[doors]</code> section. If there is one, set <code class="font-mono">enabled = true</code> in it. If there is none, add one:
				</p>
				<p class="text-app-text-3">
					{{ version ? `${name} has version ${version} of the Procy client. From ${ENABLED_BY_LINES_CLIENT}, this step isn’t needed.` : `From version ${ENABLED_BY_LINES_CLIENT} of the Procy client, this step isn’t needed.` }}
				</p>
				<ConfigLines
					:file="configPath(system)"
					:lines="DOORS_SECTION"
					:label="`the [doors] section for ${name}`"
				/>
				<p class="font-medium text-app-text">
					The file may have only one [doors] section. With a second one, the Procy client doesn’t start.
				</p>
			</li>
			<li class="flex min-w-0 flex-col gap-2">
				<p>
					<template v-if="sectionNeeded">
						<span class="font-semibold text-app-text">2.</span> Add these lines under that section:
					</template>
					<template v-else>
						<span class="font-semibold text-app-text">1.</span> Add these lines at the end of the config file on {{ name }}:
					</template>
				</p>
				<ConfigLines
					:file="configPath(system)"
					:lines="config"
					:label="`the config lines for ${name}`"
				/>
				<p
					v-if="role === 'exit'"
					class="text-app-text-3"
				>
					If the file already has a <code class="font-mono">[[doors.exit]]</code> with this target, add the {{ entries > 1 ? 'keys' : 'key' }} to its
					<code class="font-mono">entry_keys</code> instead.
				</p>
			</li>
			<li
				v-if="firewall"
				class="flex min-w-0 flex-col gap-2"
			>
				<p>
					<span class="font-semibold text-app-text">{{ sectionNeeded ? 3 : 2 }}.</span> Let the allowed sources through the Windows firewall. Run this in PowerShell as administrator:
				</p>
				<CommandLine
					:command="firewall"
					:label="`the firewall command for ${name}`"
				/>
			</li>
			<li class="flex min-w-0 flex-col gap-2">
				<p>
					<span class="font-semibold text-app-text">{{ 2 + Number(sectionNeeded) + Number(!!firewall) }}.</span>
					Restart the Procy client on {{ name }}. Connections through this device end, and it reconnects by itself.
					<template v-if="system === 'windows'">
						In PowerShell as administrator:
					</template>
				</p>
				<CommandLine
					v-if="restartCommand(system)"
					:command="restartCommand(system)"
					:label="`the restart command for ${name}`"
				/>
			</li>
		</ol>

		<div class="flex min-w-0 flex-col gap-2 border-t border-app-border-subtle pt-4 text-[13px] text-app-text-2">
			<h4 class="font-semibold text-app-text">
				Key of {{ name }}
			</h4>
			<p
				v-if="fingerprint"
				class="break-all font-mono text-app-text"
			>
				{{ fingerprint }}
			</p>
			<p v-else>
				Not known yet. {{ name }} has to connect to Procy once with a Procy client of version {{ FIRST_DOORS_CLIENT }} or newer.
			</p>
			<p>
				{{ system === 'windows' ? 'Check this on the device, in PowerShell as administrator:' : 'Check this on the device:' }}
			</p>
			<CommandLine
				:command="keyCommand(system)"
				:label="`the command that prints the key of ${name}`"
			/>
		</div>
	</section>
</template>

<script setup lang="ts">
import CommandLine from '~/components/drives/CommandLine.vue';
import ConfigLines from '~/components/doors/ConfigLines.vue';
import DoorStatusPill from '~/components/doors/DoorStatusPill.vue';
import OpSegmented from '~/components/operate/OpSegmented.vue';
import {
	configPath, deviceLinesReady, devicesOf, DOORS_SECTION, ENABLED_BY_LINES_CLIENT, FIRST_DOORS_CLIENT, firewallCommand, isGroup, keyCommand, listNames,
	missingKeysFor, needsDoorsEnabled, restartCommand, type Door, type DoorDevice, type OsKind,
} from '~/utils/doors';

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
	const what = role.value === 'entry' ? 'Entry device' : 'Exit device';
	return same.length > 1 ? `${what} ${same.indexOf(props.device) + 1}` : what;
});
const missing = computed(() => missingKeysFor(props.door, props.device));
const config = computed(() => props.device.config.trimEnd());
const sectionNeeded = computed(() => needsDoorsEnabled(props.version));
const ready = computed(() => deviceLinesReady(props.door, props.device));
const fingerprint = computed(() => props.device.fingerprint);
const firewall = computed(() => (role.value === 'entry' && system.value === 'windows' ? firewallCommand(props.door) : ''));
</script>
