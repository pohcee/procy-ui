<template>
	<SettingsLayout
		:heading="t('Device profiles')"
		:description="t('Settings for many devices at once, kept in Procy instead of in each device’s rport.conf.')"
	>
		<template
			v-if="deviceProfiles && isAdmin"
			#actions
		>
			<AppButton to="/device-profiles/edit">
				<Plus
					class="h-4 w-4"
					aria-hidden="true"
				/>
				{{ t('Add profile') }}
			</AppButton>
		</template>

		<AppCard v-if="!ready">
			<p class="text-sm text-app-text-3">
				{{ t('Loading…') }}
			</p>
		</AppCard>
		<AppCard v-else-if="!isAdmin || !deviceProfiles">
			<p class="text-sm text-app-text-3">
				{{ isAdmin ? t('This server doesn’t have device profiles.') : t('Only administrators can see and change device profiles.') }}
			</p>
		</AppCard>
		<template v-else>
			<AppCard flush>
				<div
					v-if="error"
					role="alert"
					class="px-4 py-10 text-center text-sm text-app-danger"
				>
					{{ t('Couldn’t load the device profiles: {error}', { error }) }}
				</div>
				<div
					v-else-if="!profiles"
					class="px-4 py-10 text-center text-sm text-app-text-3"
				>
					{{ t('Loading device profiles…') }}
				</div>
				<div
					v-else-if="!profiles.length"
					class="flex flex-col items-center gap-2 px-4 py-12 text-center"
				>
					<SlidersHorizontal
						class="h-8 w-8 text-app-text-4"
						aria-hidden="true"
					/>
					<p class="text-sm font-medium text-app-text">
						{{ t('No device profiles yet') }}
					</p>
					<p class="max-w-md text-[13px] text-app-text-3">
						{{ profileStorage ? t('A profile says how the devices of a group are monitored, and which tunnels, copies and cloud drives they have. Devices that join the group later get the same.') : profileTunnels ? t('A profile says how the devices of a group are monitored and which tunnels they have. Devices that join the group later get the same.') : t('A profile says how the devices of a group are monitored. Devices that join the group later get the same settings.') }}
					</p>
					<AppButton
						class="mt-2"
						to="/device-profiles/edit"
					>
						<Plus
							class="h-4 w-4"
							aria-hidden="true"
						/>
						{{ t('Add profile') }}
					</AppButton>
				</div>
				<ol
					v-else
					v-list-scroll
					class="divide-y divide-app-border-subtle"
				>
					<li
						v-for="(p, i) in profiles"
						:key="p.id"
						class="flex items-start gap-3 px-4 py-3.5"
					>
						<div
							v-if="profiles.length > 1"
							class="flex flex-none flex-col items-center"
						>
							<button
								type="button"
								class="move"
								:disabled="i === 0"
								:data-move="`${p.id}:-1`"
								:aria-label="t('Move {name} up', { name: p.name })"
								@click="move(i, -1)"
							>
								<ChevronUp
									class="h-4 w-4"
									aria-hidden="true"
								/>
							</button>
							<span class="text-xs font-semibold tabular-nums text-app-text-3">{{ i + 1 }}</span>
							<button
								type="button"
								class="move"
								:disabled="i === profiles.length - 1"
								:data-move="`${p.id}:1`"
								:aria-label="t('Move {name} down', { name: p.name })"
								@click="move(i, 1)"
							>
								<ChevronDown
									class="h-4 w-4"
									aria-hidden="true"
								/>
							</button>
						</div>
						<div class="min-w-0 flex-1">
							<NuxtLink
								:to="editLink(p.id)"
								class="text-sm font-semibold text-app-text [overflow-wrap:anywhere] hover:underline"
							>{{ p.name }}</NuxtLink>
							<p
								v-if="p.description"
								class="mt-0.5 line-clamp-2 text-[13px] text-app-text-3"
							>
								{{ p.description }}
							</p>
							<div class="mt-2 grid gap-x-6 gap-y-2 lg:grid-cols-2">
								<div class="min-w-0">
									<p class="text-xs text-app-text-3">
										{{ t('For') }}
									</p>
									<p
										:class="['text-[13px] [overflow-wrap:anywhere]', targetsText(p) ? 'text-app-text-2' : 'font-medium text-app-warn']"
									>
										{{ targetsText(p) || t('No group and no device yet') }}
									</p>
									<p class="text-xs text-app-text-3">
										{{ tn('{n} device', '{n} devices', p.numDevices) }}
									</p>
								</div>
								<div class="min-w-0">
									<p class="text-xs text-app-text-3">
										{{ t('Sets') }}
									</p>
									<ul
										v-if="!setsNothing(p.settings) || p.tunnels.length || storageLines(p.storage).length"
										class="flex flex-col gap-0.5 text-[13px] text-app-text-2"
									>
										<li
											v-for="line in settingLines(p.settings)"
											:key="line.setting"
											class="line-clamp-2 [overflow-wrap:anywhere]"
										>
											{{ line.name }}: <span class="text-app-text">{{ line.value }}</span>
										</li>
										<li
											v-if="p.tunnels.length"
											class="line-clamp-2 [overflow-wrap:anywhere]"
										>
											{{ tunnelsText(p.tunnels) }}
										</li>
										<li
											v-for="line in storageLines(p.storage)"
											:key="line"
											class="line-clamp-2 [overflow-wrap:anywhere]"
										>
											{{ line }}
										</li>
									</ul>
									<p
										v-else
										class="text-[13px] font-medium text-app-warn"
									>
										{{ t('Nothing yet') }}
									</p>
								</div>
							</div>
						</div>
						<SettingsRowActions
							:items="rowActions(p)"
							:label="t('Actions for {name}', { name: p.name })"
						/>
					</li>
				</ol>
			</AppCard>

			<p
				class="sr-only"
				aria-live="polite"
			>
				{{ moved }}
			</p>
			<p class="flex items-start gap-2 px-1 text-[13px] text-app-text-3">
				<Info
					class="mt-0.5 h-4 w-4 shrink-0"
					aria-hidden="true"
				/>
				<span>
					{{ t('When several profiles set the same for a device, the one higher in this list counts. A device’s own settings (the Settings tab on its page) come before every profile. What nothing sets here stays as the device’s rport.conf has it.') }}
					<a
						:href="docsPath(DEVICE_PROFILES_DOCS_URL)"
						target="_blank"
						rel="noopener"
						class="text-app-link hover:underline"
					>{{ t('Learn more') }}</a>
				</span>
			</p>
		</template>

		<Modal
			v-model="deleteOpen"
			:title="t('Delete device profile?')"
			:ok-text="t('Delete')"
			:cancel-text="t('Cancel')"
			:show-cancel="true"
			@ok="confirmDelete"
		>
			<p class="text-sm text-app-text-2">
				<AppRich :text="t('Do you want to delete the profile {profile}?')">
					<template #profile>
						<span class="font-semibold text-app-text">{{ active?.name }}</span>
					</template>
				</AppRich>
				{{ t('Its devices then use the next profile that sets the same, or their rport.conf.') }}
				<template v-if="active?.tunnels.length">
					{{ t('The tunnels it made on its devices are deleted, and their connections end.') }}
				</template>
				<template v-if="active && storageLines(active.storage).length">
					{{ t('The copies and cloud drives it made are removed from its devices. Files stay on the devices and in the bucket.') }}
				</template>
			</p>
		</Modal>
	</SettingsLayout>
</template>

<script setup lang="ts">
import { ChevronDown, ChevronUp, Info, Pencil, Plus, SlidersHorizontal, Trash2 } from 'lucide-vue-next';
import AppRich from '~/components/app/AppRich.vue';
import { apiErrorCode } from '~/utils/billing';
import {
	DEVICE_PROFILES_DOCS_URL, movedIds, profileErrorMessage, setsNothing, settingLines, targetsText, type DeviceProfile,
} from '~/utils/deviceProfiles';
import { docsPath } from '~/utils/docs';
import { t, tn } from '~/utils/i18n';
import { storageLines } from '~/utils/profileStorage';
import { tunnelsText } from '~/utils/profileTunnels';

const { $api } = useNuxtApp();
const snackbar = useSnackbar();
const { isAdmin, profileReady } = useIsAdmin();
const { deviceProfiles, profileTunnels, profileStorage } = useCapabilities();
const statusStore = useStatusStore();
const ready = computed(() => !!statusStore.status?.version && profileReady.value);

const profiles = ref<DeviceProfile[] | null>(null);
const error = ref('');
const load = async () => {
	try {
		profiles.value = await $api.deviceProfiles.list();
		error.value = '';
	}
	catch (e) {
		error.value = profileErrorMessage(e);
	}
};
watch(() => isAdmin.value && deviceProfiles.value, (can) => {
	if (can) void load();
}, { immediate: true });

const editLink = (id: string) => ({ path: '/device-profiles/edit', query: { id } });

let moving = false;
/** Said by screen readers after a move. */
const moved = ref('');
const move = async (index: number, by: -1 | 1) => {
	const ids = movedIds((profiles.value ?? []).map(p => p.id), index, by);
	if (!ids || moving) return;
	moving = true;
	const { id, name } = profiles.value![index]!;
	try {
		profiles.value = await $api.deviceProfiles.setOrder(ids);
		moved.value = t('{name} is now number {n}.', { name, n: index + by + 1 });
		// the arrow that was used moved with the profile; at the end of the list only the other one can be used
		await nextTick();
		for (const direction of [by, -by]) {
			const button = document.querySelector<HTMLButtonElement>(`[data-move="${CSS.escape(`${id}:${direction}`)}"]`);
			if (!button || button.disabled) continue;
			button.focus();
			break;
		}
	}
	catch (e) {
		snackbar.add({ type: 'error', text: t('Couldn’t change the order: {error}', { error: profileErrorMessage(e) }) });
		if (apiErrorCode(e) === 'order_changed') await load();
	}
	finally {
		moving = false;
	}
};

const deleteOpen = ref(false);
const active = ref<DeviceProfile | null>(null);
const confirmDelete = async () => {
	if (!active.value) return;
	try {
		await $api.deviceProfiles.delete(active.value.id);
	}
	catch (e) {
		snackbar.add({ type: 'error', text: t('Couldn’t delete the device profile: {error}', { error: profileErrorMessage(e) }) });
		return;
	}
	snackbar.add({ type: 'success', text: t('Device profile deleted') });
	deleteOpen.value = false;
	await load();
};

const rowActions = (p: DeviceProfile) => [
	{ label: t('Edit'), icon: Pencil, action: () => navigateTo(editLink(p.id)) },
	{
		label: t('Delete'), icon: Trash2, danger: true, action: () => {
			active.value = p;
			deleteOpen.value = true;
		},
	},
];
</script>

<style scoped>
@reference "~/assets/css/tailwind.css";

.move {
	@apply inline-flex h-7 w-7 items-center justify-center rounded-md text-app-text-3 hover:bg-app-hover hover:text-app-text disabled:cursor-default disabled:opacity-30;
}
</style>
