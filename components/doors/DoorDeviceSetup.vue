<template>
	<!-- What one of the two devices of a tunnel needs: the lines for its config file, a restart, and its key to compare. -->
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
					{{ role === 'entry' ? 'Entry device' : 'Exit device' }}: <span class="font-mono">{{ name }}</span>
				</h3>
				<p class="mt-0.5 text-[13px] text-app-text-3">
					{{ role === 'entry' ? 'Listens for the machines on its network.' : 'Connects to the target.' }}
				</p>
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
			<p class="rounded-[10px] bg-app-warn-bg p-3 text-app-warn [overflow-wrap:anywhere]">
				Don’t use these lines yet: the key of <span class="font-mono">{{ otherName }}</span> is missing. {{ otherName }} has to connect to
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
					If the file already has a <code class="font-mono">[[doors.exit]]</code> with this target, add the key to its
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
import OpSegmented from '~/components/operate/OpSegmented.vue';
import {
	configPath, DOORS_SECTION, ENABLED_BY_LINES_CLIENT, FIRST_DOORS_CLIENT, firewallCommand, keyCommand, linesReady, needsDoorsEnabled, restartCommand,
	type Door, type OsKind,
} from '~/utils/doors';

/** `os`: null when it isn't known; then the person picks it. `version`: of the device's Procy client, '' when unknown. */
const props = defineProps<{ door: Door; role: 'entry' | 'exit'; os: OsKind | null; version: string }>();

const uid = useId();
const picked = ref<'linux' | 'windows'>('linux');
const system = computed<OsKind>(() => props.os ?? picked.value);

const entry = computed(() => props.role === 'entry');
const name = computed(() => (entry.value ? props.door.entryName : props.door.exitName));
const otherName = computed(() => (entry.value ? props.door.exitName : props.door.entryName));
const config = computed(() => (entry.value ? props.door.entryConfig : props.door.exitConfig).trimEnd());
const sectionNeeded = computed(() => needsDoorsEnabled(props.version));
const ready = computed(() => linesReady(props.door, props.role));
const fingerprint = computed(() => (entry.value ? props.door.entryFingerprint : props.door.exitFingerprint));
const firewall = computed(() => (entry.value && system.value === 'windows' ? firewallCommand(props.door) : ''));
</script>
