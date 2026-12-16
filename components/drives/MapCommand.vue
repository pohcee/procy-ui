<template>
	<!-- A website can't make a drive, so this is the command that does. -->
	<section
		:aria-labelledby="`${uid}-title`"
		class="flex flex-col gap-3.5 rounded-[14px] border border-app-teal bg-app-surface p-[18px]"
	>
		<div class="flex flex-wrap items-center justify-between gap-3">
			<h2
				:id="`${uid}-title`"
				ref="heading"
				tabindex="-1"
				class="min-w-0 scroll-mt-24 text-[15px] font-semibold leading-snug text-app-text outline-hidden [overflow-wrap:anywhere]"
			>
				Map <span class="font-mono">{{ sourceTitle(source) }}</span> on your computer
			</h2>
			<OpSegmented
				v-model="system"
				label="Your computer"
				:options="SYSTEMS"
			/>
		</div>

		<p
			v-if="!commands.length"
			class="text-[13px] text-app-danger"
		>
			This name has characters that can’t be typed in a command.
		</p>
		<div
			v-for="(entry, i) in commands"
			:key="entry.shell"
			class="flex flex-col gap-1.5"
		>
			<p
				v-if="entry.shell"
				class="text-[13px] font-medium text-app-text-2"
			>
				{{ entry.shell }}
			</p>
			<div class="flex items-center gap-2.5 rounded-[10px] bg-[#0F151D] py-1.5 pl-3.5 pr-1.5">
				<code
					tabindex="0"
					class="min-w-0 flex-1 overflow-x-auto whitespace-pre rounded py-1 font-mono text-[13px] text-[#E6EBF2] focus-visible:outline focus-visible:outline-2 focus-visible:outline-app-accent"
				>{{ entry.command }}</code>
				<button
					type="button"
					class="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-lg bg-[#222B37] px-3.5 text-[13px] font-medium text-[#E6EBF2] hover:bg-[#2A3442] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
					@click="copy(i)"
				>
					<component
						:is="copied === i ? Check : Copy"
						class="h-3.5 w-3.5"
						aria-hidden="true"
					/>
					{{ copied === i ? 'Copied' : 'Copy' }}<span
						v-if="entry.shell"
						class="sr-only"
					> for {{ entry.shell }}</span>
				</button>
			</div>
		</div>

		<OpCheckbox
			:model-value="readOnly || alwaysReadOnly"
			:disabled="alwaysReadOnly"
			@update:model-value="readOnly = $event === true"
		>
			Read only<span
				v-if="alwaysReadOnly"
				class="text-app-text-3"
			>, set for everyone who maps it</span>
		</OpCheckbox>

		<div class="flex flex-col gap-1.5 text-[13px] leading-normal text-app-text-3">
			<p
				v-if="!online"
				class="font-medium text-app-warn"
			>
				{{ device.name || device.id }} is offline. The command works once it is connected.
			</p>
			<p v-if="admin">
				Windows opens its own folders this way only to the built-in Administrator and to domain administrators. With
				another account, share the folder in Windows and enter <span class="whitespace-nowrap font-mono">\\localhost\name</span> under Another folder.
			</p>
			<p v-if="system === 'windows'">
				The first time, install
				<a
					:href="PROGRAM_URL"
					target="_blank"
					rel="noopener"
					:class="linkClass"
				>Procy for Windows</a>. It includes the drive driver and needs an administrator once.
			</p>
			<p v-else>
				Needs the
				<a
					:href="PROGRAM_URL"
					target="_blank"
					rel="noopener"
					:class="linkClass"
				>procy program</a> and FUSE, which most Linux desktops have.{{ mac ? ' There is none for Mac yet.' : '' }}
			</p>
		</div>
	</section>
</template>

<script setup lang="ts">
import { Check, Copy } from 'lucide-vue-next';
import OpCheckbox from '~/components/operate/OpCheckbox.vue';
import OpSegmented from '~/components/operate/OpSegmented.vue';
import { copyText } from '~/utils/clipboard';
import { mountCommands, needsWindowsAdmin, PROGRAM_URL, sourceTitle, type ComputerSystem, type DriveSource } from '~/utils/drives';

const props = defineProps<{
	device: { id: string; name?: string };
	online: boolean;
	/** The device runs Windows. */
	windows: boolean;
	source: DriveSource;
	account?: string;
	/** A saved shared drive that is read only: the server sees to it. */
	alwaysReadOnly: boolean;
	/** Letters and folders this person has in use. */
	used: string[];
}>();

/** The computer that maps the drive. */
const system = defineModel<ComputerSystem>('system', { required: true });
const SYSTEMS: { value: ComputerSystem; label: string }[] = [{ value: 'windows', label: 'Windows' }, { value: 'linux', label: 'Linux' }];
const linkClass = 'font-medium text-app-link hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent';

const uid = useId();
const snackbar = useSnackbar();
const mac = /Macintosh/.test(navigator.userAgent);
const readOnly = ref(false);

const commands = computed(() => mountCommands({
	device: props.device,
	source: props.source,
	system: system.value,
	account: props.account,
	readOnly: readOnly.value && !props.alwaysReadOnly,
	used: props.used,
}));
const admin = computed(() => needsWindowsAdmin(props.source, props.windows));

const copied = ref<number | null>(null);
let timer: ReturnType<typeof setTimeout> | undefined;
onBeforeUnmount(() => clearTimeout(timer));
watch(commands, () => {
	copied.value = null;
});
const copy = async (i: number) => {
	const command = commands.value[i]?.command;
	if (!command) return;
	if (!await copyText(command)) {
		snackbar.add({ type: 'error', text: 'Could not copy to the clipboard' });
		return;
	}
	copied.value = i;
	clearTimeout(timer);
	timer = setTimeout(() => {
		copied.value = null;
	}, 1500);
};

const heading = ref<HTMLElement | null>(null);
defineExpose({
	/** After a choice: on a phone this is far below it. */
	show: () => {
		heading.value?.focus({ preventScroll: true });
		const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		heading.value?.closest('section')?.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' });
	},
});
</script>
