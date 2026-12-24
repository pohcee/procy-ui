<!--
	Opens a session in the user's own SSH or remote desktop app (composables/useOwnApp.ts). One for the whole app.
	The procy command comes first; the tunnel follows under "Without procy". A website can't see whether an app
	opened, so the command or address is always there to copy.
-->
<template>
	<DialogRoot
		:open="state !== 'closed'"
		@update:open="value => { if (!value) close(); }"
	>
		<DialogPortal>
			<DialogOverlay class="fixed inset-0 z-[100] bg-black/50" />
			<DialogContent
				:aria-describedby="undefined"
				class="fixed inset-x-0 bottom-0 z-[200] flex max-h-[92dvh] flex-col rounded-t-2xl border border-app-border bg-app-surface text-left text-app-text shadow-2xl focus:outline-hidden sm:inset-x-4 sm:bottom-auto sm:top-1/2 sm:mx-auto sm:max-w-[520px] sm:-translate-y-1/2 sm:rounded-2xl"
				@close-auto-focus.prevent="focusOpener"
			>
				<div class="flex items-start justify-between gap-3 px-5 pt-4">
					<DialogTitle class="min-w-0 break-words pt-2 text-[17px] font-semibold leading-snug [overflow-wrap:anywhere]">
						{{ kind === 'rdp' ? t('Open {device} in your remote desktop app', { device: deviceName }) : t('Open {device} in your SSH app', { device: deviceName }) }}
					</DialogTitle>
					<DialogClose
						:aria-label="t('Close')"
						class="-mr-2 inline-flex h-11 w-11 flex-none items-center justify-center rounded-lg text-app-text-3 hover:bg-app-hover hover:text-app-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-app-accent"
					>
						<X
							class="h-5 w-5"
							aria-hidden="true"
						/>
					</DialogClose>
				</div>

				<form
					class="flex min-h-0 flex-col"
					novalidate
					@submit.prevent="openAgain"
				>
					<div class="flex min-h-[132px] flex-col gap-4 overflow-y-auto px-5 pb-5 pt-2 text-sm leading-relaxed text-app-text-2">
						<p
							v-if="state === 'procy' && !refusesPeople"
							role="status"
						>
							{{ t('Public ports are off in this organization, so there is no tunnel for your app. procy connects without one.') }}
						</p>
						<p
							v-if="procy && refusesPeople"
							class="rounded-[10px] border border-app-border bg-app-warn-row p-3.5"
						>
							{{ REFUSES_PEOPLE_TEXT }}
						</p>
						<section
							v-else-if="procy"
							:aria-labelledby="`${uid}-procy`"
							class="flex flex-col gap-1.5"
						>
							<h3
								:id="`${uid}-procy`"
								class="text-[13px] font-medium text-app-text-2"
							>
								{{ t('With procy') }}
							</h3>
							<p>{{ kind === 'rdp' ? t('Run this in a terminal on your computer. It opens your remote desktop app.') : t('Run this in a terminal on your computer.') }}</p>
							<CommandLine
								:command="procy"
								:label="t('the procy command for {device}', { device: deviceName })"
							/>
							<a
								:href="PROCY_DOCS_URL"
								target="_blank"
								rel="noopener"
								class="-my-1 inline-flex min-h-11 items-center self-start text-[13px] text-app-link underline-offset-2 hover:underline"
							>{{ t('Install procy') }}</a>
						</section>

						<h3
							v-if="procy && state !== 'procy'"
							class="border-t border-app-border pt-4 text-[13px] font-medium text-app-text-2"
						>
							{{ t('Without procy') }}
						</h3>

						<div role="status">
							<p
								v-if="state === 'working'"
								class="flex items-center gap-2.5 py-2"
							>
								<LoaderCircle
									class="h-5 w-5 flex-none animate-spin text-app-text-3"
									aria-hidden="true"
								/>
								{{ t('Opening a tunnel…') }}
							</p>
							<p v-else-if="state === 'ready'">
								{{ readyText }}
							</p>
						</div>

						<div
							v-if="state === 'problem' && problem"
							role="alert"
							class="flex items-start gap-3 rounded-[10px] border border-app-border bg-app-warn-row p-3.5"
						>
							<TriangleAlert
								class="mt-0.5 h-[18px] w-[18px] flex-none text-app-warn"
								aria-hidden="true"
							/>
							<div class="min-w-0 [overflow-wrap:anywhere]">
								<p class="font-semibold text-app-text">
									{{ problem.title }}
								</p>
								<p>{{ problem.text }}</p>
							</div>
						</div>

						<template v-if="state === 'ready' && ready">
							<div class="flex flex-col gap-1.5">
								<label
									:for="`${uid}-user`"
									class="text-[13px] font-medium text-app-text-2"
								>{{ t('Username on {device}', { device: deviceName }) }}</label>
								<input
									:id="`${uid}-user`"
									ref="userInput"
									v-model="username"
									type="text"
									autocomplete="off"
									autocapitalize="none"
									spellcheck="false"
									:placeholder="kind === 'rdp' ? t('Optional') : t('e.g. root')"
									:aria-invalid="invalidUsername || undefined"
									:aria-describedby="invalidUsername ? `${uid}-user-error` : undefined"
									class="h-11 rounded-[10px] border border-app-border-strong bg-app-surface-2 px-3 font-mono text-base text-app-text focus:border-app-accent focus:outline-hidden sm:text-sm"
								>
								<span
									v-if="invalidUsername"
									:id="`${uid}-user-error`"
									class="text-[13px] text-app-danger"
								>{{ t('This can’t be used as a username.') }}</span>
							</div>

							<div class="flex flex-col gap-1.5">
								<p class="text-[13px] font-medium text-app-text-2">
									{{ kind === 'rdp' ? t('Address') : t('Command') }}
								</p>
								<div class="flex items-center gap-2 rounded-[10px] bg-[#0F151D] py-1 pl-3 pr-1">
									<code
										ref="commandText"
										tabindex="0"
										class="min-w-0 flex-1 whitespace-normal break-all rounded py-2 font-mono text-[13px] text-[#E6EBF2] focus-visible:outline focus-visible:outline-2 focus-visible:outline-app-accent"
									>{{ command }}</code>
									<button
										type="button"
										:aria-label="kind === 'rdp' ? t('Copy the address') : t('Copy the command')"
										class="inline-flex h-11 flex-none items-center gap-1.5 rounded-lg bg-[#222B37] px-3 text-[13px] font-medium text-[#E6EBF2] hover:bg-[#2A3442] focus-visible:outline focus-visible:outline-2 focus-visible:outline-app-accent"
										@click="copyCommand"
									>
										<component
											:is="copied ? Check : Copy"
											class="h-3.5 w-3.5"
											aria-hidden="true"
										/>
										{{ copied ? t('Copied') : t('Copy') }}
									</button>
								</div>
								<span
									class="text-[13px] text-app-text-3"
									role="status"
								>{{ copyNote }}</span>
							</div>

							<div class="flex flex-col gap-1 text-[13px] text-app-text-3 [overflow-wrap:anywhere]">
								<p>
									{{ kind === 'ssh' ? t('Your app asks for the password, or uses your own SSH key. Procy doesn’t pass on saved passwords.') : t('Your app asks for the password. Procy doesn’t pass on saved passwords.') }}
								</p>
								<p>{{ tunnelAccessText(ready.tunnel, ready.ip) }}</p>
								<button
									v-if="kind === 'rdp'"
									type="button"
									class="-my-1 inline-flex min-h-11 items-center self-start text-app-link underline-offset-2 hover:underline"
									@click="switchRdpMethod"
								>
									{{ downloadsFile ? t('Open an rdp:// link instead') : t('Download an .rdp file instead') }}
								</button>
							</div>
						</template>
					</div>

					<div class="flex items-center justify-end gap-2.5 border-t border-app-border px-5 pt-3.5 [padding-bottom:calc(0.875rem+env(safe-area-inset-bottom))]">
						<AppButton
							variant="secondary"
							@click="close"
						>
							{{ state === 'ready' || state === 'procy' ? t('Close') : t('Cancel') }}
						</AppButton>
						<AppButton
							v-if="state === 'problem'"
							@click="retry"
						>
							{{ t('Try again') }}
						</AppButton>
						<AppButton
							v-else-if="state !== 'procy'"
							type="submit"
							:disabled="state !== 'ready' || invalidUsername"
						>
							{{ openLabel }}
						</AppButton>
					</div>
				</form>
			</DialogContent>
		</DialogPortal>
	</DialogRoot>
</template>

<script setup lang="ts">
import { t } from '~/utils/i18n';
import { Check, Copy, LoaderCircle, TriangleAlert, X } from 'lucide-vue-next';
import { DialogClose, DialogContent, DialogOverlay, DialogPortal, DialogRoot, DialogTitle } from 'reka-ui';
import CommandLine from '~/components/drives/CommandLine.vue';
import { useOwnApp } from '~/composables/useOwnApp';
import { copyText } from '~/utils/clipboard';
import { PROCY_DOCS_URL, tunnelAccessText } from '~/utils/ownApp';
import { REFUSES_PEOPLE_TEXT } from '~/utils/publicPorts';

const {
	state, kind, deviceName, ready, problem, username, invalidUsername, launched, command, procy, downloadsFile, refusesPeople,
	close, openAgain, switchRdpMethod, rememberUsername, retry, focusOpener,
} = useOwnApp();

const uid = useId();
const userInput = ref<HTMLInputElement | null>(null);
const commandText = ref<HTMLElement | null>(null);

const readyText = computed(() => {
	const rdp = kind.value === 'rdp';
	if (launched.value) {
		if (downloadsFile.value) {
			return rdp
				? t('The .rdp file is downloaded. Open it with your remote desktop app, or enter this address in your app.')
				: t('The .rdp file is downloaded. Open it with your remote desktop app, or run this command in a terminal.');
		}
		return rdp
			? t('Your app should open now. If it doesn’t, enter this address in your app.')
			: t('Your app should open now. If it doesn’t, run this command in a terminal.');
	}
	if (kind.value === 'ssh' && !username.value.trim()) return t('The tunnel is ready. Enter your username on the device.');
	return rdp
		? t('The tunnel is ready. Open your app, or enter this address in your app.')
		: t('The tunnel is ready. Open your app, or run this command in a terminal.');
});
const openLabel = computed(() => {
	if (downloadsFile.value) return launched.value ? t('Download again') : t('Download .rdp file');
	if (launched.value) return t('Open again');
	return kind.value === 'rdp' ? t('Open remote desktop app') : t('Open SSH app');
});

const copied = ref(false);
const copyNote = ref('');
const copyCommand = async () => {
	rememberUsername();
	copied.value = await copyText(command.value);
	if (copied.value) {
		copyNote.value = '';
		setTimeout(() => {
			copied.value = false;
		}, 2000);
		return;
	}
	if (commandText.value) window.getSelection()?.selectAllChildren(commandText.value);
	copyNote.value = t('Your browser doesn’t allow copying here. Select the text and copy it yourself.');
};

watch(state, async (now) => {
	copied.value = false;
	copyNote.value = '';
	if (now !== 'ready' || launched.value || username.value) return;
	await nextTick();
	userInput.value?.focus();
});

// It belongs to the page it was opened on and to the signed-in user.
const route = useRoute();
const tokenStore = useTokenStore();
watch([() => route.path, () => tokenStore.authenticated], close);
onBeforeUnmount(close);
</script>
