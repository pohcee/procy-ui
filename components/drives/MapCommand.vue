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
			v-for="entry in commands"
			:key="entry.shell"
			class="flex flex-col gap-1.5"
		>
			<p
				v-if="entry.shell"
				class="text-[13px] font-medium text-app-text-2"
			>
				{{ entry.shell }}
			</p>
			<CommandLine
				:command="entry.command"
				:label="entry.shell && `for ${entry.shell}`"
			/>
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

		<div
			v-if="!online || admin"
			class="flex flex-col gap-1.5 text-[13px] leading-normal text-app-text-3"
		>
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
		</div>

		<details class="group border-t border-app-border pt-1 text-[13px] leading-normal text-app-text-2">
			<summary class="flex h-11 w-fit cursor-pointer list-none items-center gap-1.5 rounded-lg pr-2 font-medium text-app-link focus-visible:outline focus-visible:outline-2 focus-visible:outline-app-accent [&::-webkit-details-marker]:hidden">
				<ChevronRight
					class="h-4 w-4 transition-transform group-open:rotate-90"
					aria-hidden="true"
				/>
				First time on this computer?
			</summary>
			<ol class="flex list-decimal flex-col gap-3 pb-1 pl-5 pt-1">
				<li v-if="system === 'windows'">
					<p class="mb-1.5">
						Install Procy in PowerShell. Windows asks for an administrator once, for the drive driver.
					</p>
					<CommandLine
						:command="INSTALL_WINDOWS"
						label="to install Procy"
					/>
				</li>
				<li v-else>
					Install the
					<a
						:href="PROGRAM_URL"
						target="_blank"
						rel="noopener"
						:class="linkClass"
					>procy commands</a> and FUSE 3, which most Linux desktops have.{{ mac ? ' Drives don’t work on a Mac yet.' : '' }}
				</li>
				<li>
					<p class="mb-1.5">
						Sign in.
					</p>
					<CommandLine
						:command="`procy login --host ${server}`"
						label="to sign in"
					/>
				</li>
			</ol>
		</details>
	</section>
</template>

<script setup lang="ts">
import { ChevronRight } from 'lucide-vue-next';
import CommandLine from '~/components/drives/CommandLine.vue';
import OpCheckbox from '~/components/operate/OpCheckbox.vue';
import OpSegmented from '~/components/operate/OpSegmented.vue';
import { apiBaseUrl } from '~/utils/apiBase';
import { INSTALL_WINDOWS, mountCommands, needsWindowsAdmin, PROGRAM_URL, sourceTitle, type ComputerSystem, type DriveSource } from '~/utils/drives';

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
const mac = /Macintosh/.test(navigator.userAgent);
/** Which server the program signs in to. */
const server = apiBaseUrl(useRuntimeConfig().public.apiUrl).host;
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
