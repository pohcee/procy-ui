<!-- The files of the device, next to its terminal; over it on a phone. State: composables/useSessionFiles.ts. -->
<template>
	<section
		ref="panel"
		:aria-label="t('Files')"
		tabindex="-1"
		:class="['flex min-h-0 flex-col bg-app-surface text-app-text focus:outline-hidden', phone ? 'absolute inset-0 z-40' : 'absolute inset-y-0 left-full w-[clamp(300px,36vw,440px)] border-l border-app-border']"
		:style="phone ? { paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)', paddingLeft: 'env(safe-area-inset-left)', paddingRight: 'env(safe-area-inset-right)' } : undefined"
		@keydown.esc="onEscape"
		@dragenter="onDrag"
		@dragover="onDrag"
		@dragleave="onDragLeave"
		@drop.prevent="onDrop"
	>
		<div class="flex flex-none items-center gap-1 pl-4 pr-1 pt-1">
			<h2 class="min-w-0 flex-1 truncate text-sm font-semibold">
				{{ t('Files') }}
			</h2>
			<button
				type="button"
				:class="iconButton"
				:aria-label="t('New folder')"
				:title="t('New folder')"
				:disabled="!usable"
				@click="ask({ kind: 'folder', folder: folder!.path })"
			>
				<FolderPlus
					class="h-[18px] w-[18px]"
					aria-hidden="true"
				/>
			</button>
			<button
				type="button"
				:class="iconButton"
				:aria-label="t('Upload files')"
				:title="t('Upload files')"
				:disabled="!usable"
				@click="pick"
			>
				<Upload
					class="h-[18px] w-[18px]"
					aria-hidden="true"
				/>
			</button>
			<button
				type="button"
				:class="iconButton"
				:aria-label="t('Close files')"
				:title="t('Close')"
				@click="emit('close')"
			>
				<X
					class="h-[18px] w-[18px]"
					aria-hidden="true"
				/>
			</button>
			<input
				ref="picker"
				type="file"
				multiple
				hidden
				@change="onPicked"
			>
		</div>

		<form
			class="flex flex-none items-center gap-1 border-b border-app-border px-1 pb-2"
			@submit.prevent="goTyped"
		>
			<button
				type="button"
				:class="iconButton"
				:aria-label="t('Up one folder')"
				:title="t('Up one folder')"
				:disabled="!live || above === null"
				@click="go(above!)"
			>
				<CornerLeftUp
					class="h-[18px] w-[18px]"
					aria-hidden="true"
				/>
			</button>
			<input
				ref="pathField"
				v-model="typed"
				type="text"
				:aria-label="t('Folder')"
				autocomplete="off"
				autocorrect="off"
				autocapitalize="none"
				spellcheck="false"
				enterkeyhint="go"
				:disabled="!live"
				:class="['min-w-0 flex-1 rounded-[10px] border border-app-border-strong bg-app-surface-2 px-2.5 font-mono text-app-text focus:border-app-accent focus:outline-hidden focus:ring-2 focus:ring-app-accent/25', phone ? 'h-11 text-base' : 'h-9 text-[13px]']"
				@focus="typing = true"
				@blur="onPathBlur"
			>
			<button
				type="button"
				:class="iconButton"
				:aria-label="t('Refresh')"
				:title="t('Refresh')"
				:disabled="!live"
				@click="files.refresh()"
			>
				<RefreshCw
					:class="['h-4 w-4', loading ? 'animate-spin motion-reduce:animate-none' : '']"
					aria-hidden="true"
				/>
			</button>
		</form>

		<p
			v-if="message && folder"
			role="alert"
			class="flex flex-none items-start gap-2 border-b border-app-border bg-app-danger-bg py-1 pl-4 pr-1 text-[13px] text-app-danger"
		>
			<span class="min-w-0 flex-1 py-2.5">{{ message }}</span>
			<button
				type="button"
				:class="iconButton"
				:aria-label="t('Dismiss')"
				@click="error = ''; problem = ''"
			>
				<X
					class="h-4 w-4"
					aria-hidden="true"
				/>
			</button>
		</p>
		<p
			v-if="hint && live"
			role="status"
			class="flex flex-none items-start gap-2 border-b border-app-border bg-app-surface-2 py-1 pl-4 pr-1 text-[13px] text-app-text-2"
		>
			<span class="min-w-0 flex-1 py-2.5">{{ t('Download started. Keep this terminal open until your browser has finished it.') }}</span>
			<button
				type="button"
				:class="iconButton"
				:aria-label="t('Dismiss')"
				@click="hint = false"
			>
				<X
					class="h-4 w-4"
					aria-hidden="true"
				/>
			</button>
		</p>
		<p
			class="sr-only"
			role="status"
		>
			{{ announcement }}
		</p>

		<div
			v-if="!folder || !live"
			class="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 px-6 text-center text-sm text-app-text-2"
		>
			<template v-if="!live">
				{{ t('The terminal has ended. Connect again to see the files.') }}
			</template>
			<template v-else-if="error">
				<p role="alert">
					{{ unsupported ? t('This device doesn’t offer file transfer: its SSH server has no SFTP.') : error }}
				</p>
				<AppButton
					variant="secondary"
					@click="files.refresh()"
				>
					{{ t('Try again') }}
				</AppButton>
			</template>
			<LoaderCircle
				v-else
				class="h-5 w-5 animate-spin text-app-text-3"
				:aria-label="t('Loading')"
			/>
		</div>
		<div
			v-else
			v-bind="containerProps"
			class="min-h-0 flex-1 overscroll-contain"
			:aria-busy="loading"
		>
			<p
				v-if="!folder.entries.length"
				class="px-4 py-8 text-center text-sm text-app-text-3"
			>
				{{ t('This folder is empty.') }}
			</p>
			<ul
				v-bind="wrapperProps"
				:aria-label="showName(folder.path)"
			>
				<li
					v-for="{ data: entry, index } in rows"
					:key="entry.name"
					:aria-posinset="index + 1"
					:aria-setsize="folder.entries.length"
					class="group flex items-center pr-1 hover:bg-app-hover"
					:style="{ height: `${ROW}px` }"
				>
					<button
						type="button"
						class="flex h-full min-w-0 flex-1 items-center gap-3 pl-4 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-app-accent"
						:aria-haspopup="entry.kind === 'folder' ? undefined : 'menu'"
						@click="entry.kind === 'folder' ? go(joinPath(folder.path, entry.name)) : menu = entry.name"
					>
						<component
							:is="icons[entry.kind]"
							:class="['h-[18px] w-[18px] flex-none', entry.kind === 'folder' ? 'text-app-accent' : 'text-app-text-3']"
							aria-hidden="true"
						/>
						<span class="min-w-0 flex-1">
							<span class="block truncate text-sm">{{ showName(entry.name) }}</span>
							<span class="block truncate text-xs text-app-text-3">{{ details(entry) }}</span>
						</span>
					</button>
					<button
						v-if="entry.kind === 'file' && !phone"
						type="button"
						:class="[iconButton, 'opacity-0 focus-visible:opacity-100 group-hover:opacity-100']"
						:aria-label="t('Download {name}', { name: showName(entry.name) })"
						:title="t('Download')"
						@click="download(folder.path, entry)"
					>
						<Download
							class="h-4 w-4"
							aria-hidden="true"
						/>
					</button>
					<DropdownMenu
						:open="menu === entry.name"
						@update:open="menu = $event ? entry.name : null"
					>
						<DropdownMenuTrigger as-child>
							<button
								type="button"
								:class="iconButton"
								:aria-label="t('Actions for {name}', { name: showName(entry.name) })"
							>
								<EllipsisVertical
									class="h-4 w-4"
									aria-hidden="true"
								/>
							</button>
						</DropdownMenuTrigger>
						<DropdownMenuContent
							align="end"
							class="z-40 w-max min-w-[11rem] rounded-xl border border-app-border bg-app-surface p-1.5 text-left text-app-text shadow-lg"
							@close-auto-focus="onMenuClosed"
						>
							<DropdownMenuItem
								v-if="entry.kind === 'file'"
								:class="itemClass"
								@select="download(folder.path, entry)"
							>
								<Download
									class="h-4 w-4 text-app-text-3"
									aria-hidden="true"
								/>
								{{ t('Download') }}
							</DropdownMenuItem>
							<DropdownMenuItem
								:class="itemClass"
								@select="next = { kind: 'rename', folder: folder.path, entry }"
							>
								<Pencil
									class="h-4 w-4 text-app-text-3"
									aria-hidden="true"
								/>
								{{ t('Rename') }}
							</DropdownMenuItem>
							<DropdownMenuItem
								:class="[itemClass, 'text-app-danger focus:text-app-danger']"
								@select="next = { kind: 'delete', folder: folder.path, entry }"
							>
								<Trash2
									class="h-4 w-4"
									aria-hidden="true"
								/>
								{{ t('Delete') }}
							</DropdownMenuItem>
						</DropdownMenuContent>
					</DropdownMenu>
				</li>
			</ul>
		</div>

		<FileUploads
			v-if="uploads.length"
			:items="uploads"
			@cancel="files.queue.cancel($event)"
			@cancel-all="files.queue.cancelAll()"
			@retry="files.queue.retry($event)"
			@clear="files.queue.clear()"
		/>

		<div
			v-if="dragging"
			class="pointer-events-none absolute inset-2 z-10 flex items-center justify-center rounded-xl border-2 border-dashed border-app-accent bg-app-surface/90 px-6 text-center text-sm font-medium"
		>
			<span class="line-clamp-3 break-all">{{ t('Upload to {folder}', { folder: showName(folder?.path ?? '') }) }}</span>
		</div>

		<SessionDialog
			v-if="dialog"
			:title="dialogTitle"
			@cancel="closeDialog"
			@opened="nameField?.focus()"
		>
			<template v-if="dialog.kind === 'delete'">
				<p class="break-all font-mono text-[13px] text-app-text">
					{{ showName(joinPath(dialog.folder, dialog.entry.name)) }}
				</p>
				<p>
					{{ dialog.entry.link ? t('Only the link is deleted, not what it leads to.') : dialog.entry.kind === 'folder' ? t('Only an empty folder can be deleted.') : t('It can’t be restored.') }}
				</p>
			</template>
			<form
				v-else
				id="file-name-form"
				@submit.prevent="confirm"
			>
				<SessionField
					ref="nameField"
					v-model="newName"
					:label="t('Name')"
				/>
			</form>
			<p
				v-if="problem"
				role="alert"
				class="text-app-danger"
			>
				{{ problem }}
			</p>
			<template #ok>
				<AppButton
					:type="dialog.kind === 'delete' ? 'button' : 'submit'"
					:form="dialog.kind === 'delete' ? undefined : 'file-name-form'"
					:variant="dialog.kind === 'delete' ? 'danger' : 'primary'"
					:disabled="busy"
					@click="dialog.kind === 'delete' && confirm()"
				>
					{{ { folder: t('Create'), rename: t('Rename'), delete: t('Delete') }[dialog.kind] }}
				</AppButton>
			</template>
		</SessionDialog>
	</section>
</template>

<script setup lang="ts">
import { useDateFormat, useEventListener, useVirtualList } from '@vueuse/core';
import {
	CornerLeftUp, Download, EllipsisVertical, File as FileIcon, FileQuestion, Folder as FolderIcon, FolderPlus, LoaderCircle, Pencil, RefreshCw,
	Trash2, Upload, X,
} from 'lucide-vue-next';
import FileUploads from '~/components/session/FileUploads.vue';
import SessionDialog from '~/components/session/SessionDialog.vue';
import SessionField from '~/components/session/SessionField.vue';
import type { SessionFiles } from '~/composables/useSessionFiles';
import { t, tn } from '~/utils/i18n';
import { joinPath, nameProblem, parentPath, resolvePath, showName, type FileEntry } from '~/utils/sessionFiles';
import { formatBytes } from '~/utils/usage';

const props = defineProps<{ files: SessionFiles; live: boolean; phone: boolean }>();
const emit = defineEmits<{ (e: 'close'): void }>();
const { folder, home, loading, error, unsupported, uploads } = props.files;

/** Of a row, two lines high. */
const ROW = 56;
const icons = { folder: FolderIcon, file: FileIcon, other: FileQuestion };
const iconButton = 'inline-flex h-11 w-11 flex-none items-center justify-center rounded-lg text-app-text-2 hover:bg-app-hover hover:text-app-text disabled:pointer-events-none disabled:opacity-40';
const itemClass = 'flex h-11 w-full items-center gap-2.5 whitespace-nowrap rounded-lg px-2.5 text-sm text-app-text focus:bg-app-hover focus:text-app-text data-[highlighted]:bg-app-hover';

const panel = ref<HTMLElement | null>(null);
const picker = ref<HTMLInputElement | null>(null);
/** The entry whose menu is open. */
const menu = ref<string | null>(null);
const usable = computed(() => props.live && !!folder.value);
/** What went wrong here, as opposed to on the device. */
const problem = ref('');
const message = computed(() => (dialog.value ? error.value : problem.value || error.value));

const entries = computed(() => folder.value?.entries ?? []);
const { list: rows, containerProps, wrapperProps, scrollTo } = useVirtualList(entries, { itemHeight: ROW, overscan: 8 });

const details = (entry: FileEntry) => [
	entry.link ? t('Link') : '',
	entry.kind === 'file' ? formatBytes(entry.size) : '',
	entry.modified ? useDateFormat(entry.modified, 'YYYY-MM-DD HH:mm').value : '',
].filter(Boolean).join(' · ') || ' ';

// ---- Moving around ----

const typed = ref('');
const typing = ref(false);
const pathField = ref<HTMLInputElement | null>(null);
const above = computed(() => (folder.value ? parentPath(folder.value.path) : null));
const announcement = ref('');
const showPath = () => {
	typed.value = folder.value?.path ?? '';
	// The end of a long path tells more than its beginning.
	nextTick(() => {
		if (pathField.value) pathField.value.scrollLeft = pathField.value.scrollWidth;
	});
};
watch(folder, (now, before) => {
	if (!typing.value) showPath();
	if (now && now.path !== before?.path) {
		menu.value = null;
		scrollTo(0);
		announcement.value = tn('{folder}, {n} entry', '{folder}, {n} entries', now.entries.length, { folder: showName(now.path) });
	}
}, { immediate: true });

async function go(path: string) {
	problem.value = '';
	const had = document.activeElement;
	if (await props.files.open(path)) {
		// The row that was opened is gone, and the focus with it.
		if (!had?.isConnected || document.activeElement === document.body) panel.value?.focus();
	}
}
async function goTyped() {
	if (!home.value && /^~(\/|$)/.test(typed.value) && !await props.files.open('')) return;
	const path = resolvePath(typed.value, folder.value?.path ?? '/', home.value || '/');
	typing.value = false;
	if (props.phone) panel.value?.focus(); // closes the keyboard
	if (await props.files.open(path)) showPath();
}
/** Leaving the field without Enter changes nothing. */
function onPathBlur() {
	typing.value = false;
	if (!loading.value && !error.value) showPath();
}

watch(() => props.live, (live) => {
	if (live) void props.files.refresh();
	else dialog.value = null;
	menu.value = null;
}, { immediate: true });
onMounted(() => panel.value?.focus());

// ---- Actions ----

/** `folder`: the one on the screen when it was opened. The next one may be loading behind the dialog. */
type Dialog = { kind: 'folder'; folder: string } | { kind: 'rename' | 'delete'; folder: string; entry: FileEntry };
const dialog = ref<Dialog | null>(null);
const nameField = ref<InstanceType<typeof SessionField> | null>(null);
const newName = ref('');
const busy = ref(false);
const dialogTitle = computed(() => {
	if (dialog.value?.kind === 'folder') return t('New folder');
	if (dialog.value?.kind === 'rename') return t('Rename');
	const entry = dialog.value?.entry;
	return entry?.link ? t('Delete this link?') : entry?.kind === 'folder' ? t('Delete this folder?') : t('Delete this file?');
});

function ask(what: Dialog) {
	dialog.value = what;
	newName.value = what.kind === 'rename' ? what.entry.name : '';
	problem.value = '';
}
/** Opens after the menu, which would take the focus back. */
const next = ref<Dialog | null>(null);
function onMenuClosed(e: Event) {
	if (!next.value) return;
	e.preventDefault();
	ask(next.value);
	next.value = null;
}

async function confirm() {
	const what = dialog.value;
	if (!what || busy.value) return;
	if (what.kind !== 'delete') problem.value = nameProblem(newName.value);
	else problem.value = '';
	if (problem.value) return;
	if (what.kind === 'rename' && newName.value === what.entry.name) {
		closeDialog();
		return;
	}
	busy.value = true;
	const failed = what.kind === 'folder'
		? await props.files.createFolder(what.folder, newName.value)
		: what.kind === 'rename'
			? await props.files.rename(what.folder, what.entry.name, newName.value)
			: await props.files.remove(joinPath(what.folder, what.entry.name));
	busy.value = false;
	if (dialog.value !== what) return; // closed meanwhile
	if (failed) problem.value = failed;
	else closeDialog();
}
function closeDialog() {
	dialog.value = null;
	problem.value = '';
	nextTick(() => panel.value?.focus());
}

/** Below this size a download is over before anybody could close the window. */
const QUICK = 20 * 1024 * 1024;
const hint = ref(false);
async function download(inside: string, entry: FileEntry) {
	problem.value = '';
	hint.value = await props.files.download(joinPath(inside, entry.name)) && entry.size > QUICK;
}

// ---- Upload ----

let pickedFor = '';
function pick() {
	pickedFor = folder.value?.path ?? '';
	picker.value?.click();
}
function onPicked() {
	const input = picker.value;
	if (!input?.files) return;
	props.files.upload(pickedFor, [...input.files]);
	input.value = ''; // the same file can be chosen again
}

const dragging = ref(false);
const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files'); // i18n-ignore: a drag's type
function onDrag(e: DragEvent) {
	if (!hasFiles(e)) return;
	e.preventDefault();
	dragging.value = usable.value;
	if (e.dataTransfer) e.dataTransfer.dropEffect = usable.value ? 'copy' : 'none';
}
function onDragLeave(e: DragEvent) {
	if (!panel.value?.contains(e.relatedTarget as Node | null)) dragging.value = false;
}
function onDrop(e: DragEvent) {
	dragging.value = false;
	if (!usable.value || !folder.value || !e.dataTransfer) return;
	const files: File[] = [];
	let folders = 0;
	for (const item of e.dataTransfer.items) {
		if (item.kind !== 'file') continue;
		const file = item.getAsFile();
		if (item.webkitGetAsEntry?.()?.isDirectory) folders++;
		else if (file) files.push(file);
	}
	problem.value = folders ? t('Folders can’t be uploaded. Pack them into an archive first.') : '';
	props.files.upload(folder.value.path, files);
}
// Beside the panel, the browser would open a dropped file in place of the terminal.
useEventListener(window, ['dragover', 'drop'], (e: DragEvent) => {
	if (hasFiles(e) && !e.defaultPrevented) {
		e.preventDefault();
		if (e.dataTransfer) e.dataTransfer.dropEffect = 'none';
	}
});

function onEscape(e: KeyboardEvent) {
	// Dialogs and menus have their own.
	if (dialog.value || menu.value !== null || e.defaultPrevented) return;
	emit('close');
}
</script>
