<template>
	<!-- What one of a door's two devices needs: the lines for its config file, a restart, and its key to compare. -->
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

		<ol class="flex flex-col gap-4 text-[13px] text-app-text-2">
			<li class="flex min-w-0 flex-col gap-2">
				<p>
					<span class="font-semibold text-app-text">1.</span> Add these lines at the end of the config file on {{ name }}.
				</p>
				<OpCheckbox v-model="hasSection">
					<span class="text-[13px]">The file already has a <code class="font-mono">[doors]</code> section that is in use</span>
				</OpCheckbox>
				<ConfigLines
					:file="configPath(system)"
					:lines="configBlock(config, hasSection)"
					:label="`the config lines for ${name}`"
				/>
				<p
					v-if="hasSection"
					class="text-app-text-3"
				>
					Make sure that section has <code class="font-mono text-app-text-2">enabled = true</code>.
				</p>
				<p
					v-if="!otherFingerprint"
					class="rounded-[10px] bg-app-warn-bg p-3 text-app-warn"
				>
					Procy doesn’t know the key of {{ otherName }} yet. Print it on {{ otherName }} with the command shown for that device, and write it in place of
					<code class="font-mono">SHA256:…</code>.
				</p>
			</li>
			<li
				v-if="firewall"
				class="flex min-w-0 flex-col gap-2"
			>
				<p>
					<span class="font-semibold text-app-text">2.</span> Let the allowed sources through the Windows firewall. Run this in PowerShell as administrator:
				</p>
				<CommandLine
					:command="firewall"
					:label="`the firewall command for ${name}`"
				/>
			</li>
			<li class="flex min-w-0 flex-col gap-2">
				<p>
					<span class="font-semibold text-app-text">{{ firewall ? 3 : 2 }}.</span>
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
				Not known yet. {{ name }} reports it when its Procy client is up to date and connected.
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
import OpCheckbox from '~/components/operate/OpCheckbox.vue';
import OpSegmented from '~/components/operate/OpSegmented.vue';
import { configBlock, configPath, firewallCommand, keyCommand, restartCommand, type Door, type OsKind } from '~/utils/doors';

/** `os`: null when it isn't known; then the person picks it. */
const props = defineProps<{ door: Door; role: 'entry' | 'exit'; os: OsKind | null }>();

const uid = useId();
const hasSection = ref(false);
const picked = ref<'linux' | 'windows'>('linux');
const system = computed<OsKind>(() => props.os ?? picked.value);

const entry = computed(() => props.role === 'entry');
const name = computed(() => (entry.value ? props.door.entryName : props.door.exitName));
const otherName = computed(() => (entry.value ? props.door.exitName : props.door.entryName));
const config = computed(() => (entry.value ? props.door.entryConfig : props.door.exitConfig));
const fingerprint = computed(() => (entry.value ? props.door.entryFingerprint : props.door.exitFingerprint));
const otherFingerprint = computed(() => (entry.value ? props.door.exitFingerprint : props.door.entryFingerprint));
const firewall = computed(() => (entry.value && system.value === 'windows' ? firewallCommand(props.door) : ''));
</script>
