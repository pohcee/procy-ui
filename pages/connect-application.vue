<!--
	An application asks to be approved (/connect-application?request=…, utils/directApplication.ts): it then sets up its
	tunnels from web pages itself. An administrator sees what it asks for and, where there is an approval already, what
	changes; afterwards the browser goes back to the application.
-->
<template>
	<new-page-wrapper>
		<AppPage
			:title="t('Approve an application')"
			:description="t('The application can then set up tunnels from its web pages to your devices by itself.')"
		>
			<div class="flex w-full max-w-[680px] flex-col gap-4">
				<AppCard v-if="done">
					<div
						role="status"
						class="flex items-start gap-4"
					>
						<component
							:is="done === 'approved' ? CircleCheck : CircleX"
							:class="['h-6 w-6 shrink-0', done === 'approved' ? 'text-app-ok' : 'text-app-text-3']"
							aria-hidden="true"
						/>
						<div class="min-w-0">
							<h2 class="text-lg font-semibold text-app-text">
								{{ done === 'approved' ? t('{name} is approved', { name: request?.name ?? '' }) : t('Nothing was approved') }}
							</h2>
							<p class="mt-1 text-sm text-app-text-3">
								{{ back ? t('You are going back to the application.') : done === 'approved' ? t('Go back to the application. You can turn it off or remove it on the Organization page.') : t('You can close this page.') }}
							</p>
						</div>
					</div>
				</AppCard>
				<AppCard v-else-if="!request">
					<p
						role="alert"
						class="text-sm text-app-text-2"
					>
						{{ raw ? t('This link is damaged or incomplete. Open it again from the application.') : t('Open the link of the application again: it says what it asks for.') }}
					</p>
				</AppCard>
				<AppCard v-else-if="profileReady && !isAdmin">
					<p
						role="alert"
						class="text-sm text-app-text-2"
					>
						{{ t('Only administrators can approve an application. Send the link to one of yours.') }}
					</p>
				</AppCard>
				<AppCard v-else-if="!setting">
					<p
						:role="error ? 'alert' : 'status'"
						:class="['text-sm', error ? 'text-app-danger' : 'text-app-text-3']"
					>
						{{ error || t('Loading…') }}
					</p>
				</AppCard>
				<AppCard v-else>
					<h2
						id="application-question"
						class="text-lg font-semibold text-app-text [overflow-wrap:anywhere]"
					>
						{{ t('Approve {name}?', { name: request.name }) }}
					</h2>
					<p class="mt-1 text-sm text-app-text-3">
						{{ t('Approve only if you came here from this application yourself. Procy can’t check its name.') }}
					</p>

					<ThemedSelect
						v-if="(orgs?.length ?? 0) > 1"
						id="application-organization"
						class="mt-4"
						:model-value="current?.id"
						:options="(orgs ?? []).map(o => ({ value: o.id, label: o.name }))"
						:label="t('Organization')"
						:disabled="busy || switching"
						@update:model-value="change"
					/>

					<div
						v-if="before"
						:class="['mt-4 rounded-[10px] border p-4 text-sm', changes.length ? 'border-app-warn/40 bg-app-warn-bg text-app-warn' : 'border-app-border bg-app-surface-2 text-app-text-2']"
					>
						<template v-if="changes.length">
							<p class="font-semibold">
								{{ t('This replaces the approval of {name} ({id}) that you have already.', { name: before.name, id: before.id }) }}
							</p>
							<p
								v-if="changes.some(c => c.what === 'keys')"
								class="mt-1"
							>
								{{ t('Whoever has the new keys controls its tunnels from then on, and the old keys stop working.') }}
							</p>
							<p class="mt-1">
								{{ t('This changes:') }}
							</p>
							<dl class="mt-3 flex flex-col gap-3 text-[13px]">
								<div
									v-for="c in changes"
									:key="c.what"
								>
									<dt class="font-semibold">
										{{ labels[c.what] }}
									</dt>
									<dd
										v-for="x in c.removed"
										:key="`-${x}`"
										class="font-mono [overflow-wrap:anywhere]"
									>
										<span class="sr-only">{{ t('Until now:') }}</span><span aria-hidden="true">− </span><s>{{ textOf(c.what, x) }}</s>
									</dd>
									<dd
										v-for="x in c.added"
										:key="`+${x}`"
										class="font-mono [overflow-wrap:anywhere]"
									>
										<span class="sr-only">{{ t('New:') }}</span><span aria-hidden="true">+ </span>{{ textOf(c.what, x) }}
									</dd>
								</div>
							</dl>
						</template>
						<p v-else>
							{{ before.enabled ? t('It is approved already, and nothing changes.') : t('It is approved already but turned off. Approving turns it on again.') }}
						</p>
					</div>

					<dl class="mt-4 grid grid-cols-1 gap-x-5 gap-y-2 rounded-[10px] bg-app-surface-2 p-4 text-[13px] sm:grid-cols-[auto_minmax(0,1fr)]">
						<template
							v-for="row in facts"
							:key="row.label"
						>
							<dt class="text-app-text-3">
								{{ row.label }}
							</dt>
							<dd :class="['text-app-text [overflow-wrap:anywhere]', row.mono ? 'font-mono' : '']">
								<span
									v-for="x in row.values"
									:key="x"
									class="block"
								>{{ x }}</span>
							</dd>
						</template>
					</dl>
					<ul class="mt-4 list-disc pl-5 text-[13px] text-app-text-2">
						<li>{{ t('It can set up, change and turn off its own tunnels on every device of this organization, and only to the ports above.') }}</li>
						<li>{{ t('It sees the names of the devices it asks for, and whether they are online. It can’t open terminals, run commands or change anything else.') }}</li>
						<li>{{ t('Each change is in the audit log. You can turn it off or remove it on the Organization page.') }}</li>
					</ul>

					<p
						v-if="risky.length"
						class="mt-4 rounded-[10px] border border-app-warn/40 bg-app-warn-bg p-3 text-[13px] text-app-warn"
					>
						{{ t('This is usually the port of {program}. Are you sure? Pages would reach it directly.', { program: risky.join(', ') }) }}
					</p>
					<label
						v-if="changes.length"
						class="mt-4 flex cursor-pointer items-start gap-3 text-sm text-app-text"
					>
						<input
							v-model="sure"
							type="checkbox"
							class="st-check mt-0.5"
						>
						{{ t('I want to replace the existing approval with this one.') }}
					</label>
					<p
						v-if="error"
						role="alert"
						class="mt-4 rounded-[10px] bg-app-danger-bg p-3 text-sm text-app-danger"
					>
						{{ error }}
					</p>
					<div
						class="mt-5 flex flex-wrap justify-end gap-2"
						role="group"
						aria-labelledby="application-question"
					>
						<AppButton
							variant="secondary"
							:disabled="busy"
							@click="finish('declined')"
						>
							{{ t('Decline') }}
						</AppButton>
						<AppButton
							:disabled="busy || switching || (changes.length > 0 && !sure)"
							@click="approve"
						>
							{{ busy ? t('Approving…') : t('Approve') }}
						</AppButton>
					</div>
				</AppCard>
			</div>
		</AppPage>
	</new-page-wrapper>
</template>

<script setup lang="ts">
import { CircleCheck, CircleX } from 'lucide-vue-next';
import ThemedSelect from '~/components/custom/ThemedSelect.vue';
import { pathLabel, riskyPort, type OrgDirect, type Path } from '~/utils/direct';
import {
	applicationChanges, CONNECT_APPLICATION_PATH, keepApplicationRequest, parseApplicationRequest, returnLink, takeApplicationRequest, type ApplicationChange,
} from '~/utils/directApplication';
import { t } from '~/utils/i18n';
import { firstQuery } from '~/utils/tunnelList';

useHead({ title: () => t('Approve an application') });

const { $api } = useNuxtApp();
const { isAdmin, profileReady } = useIsAdmin();
const { orgs, current, switching, switchTo } = useMembership();

const raw = firstQuery(useRoute().query.request) || takeApplicationRequest();
const request = parseApplicationRequest(raw);
const setting = ref<OrgDirect | null>(null);
const error = ref('');
const busy = ref(false);
const sure = ref(false);
const done = ref<'approved' | 'declined' | ''>('');
const back = ref('');

watch(isAdmin, async (admin) => {
	if (!admin || !request || setting.value) return;
	try {
		setting.value = await $api.direct.organization();
	}
	catch (e) {
		error.value = httpStatusOf(e) === 404 ? t('This server doesn’t offer direct connections.') : t('Couldn’t load the setting: {error}', { error: apiErrorMessage(e) });
	}
}, { immediate: true });

const before = computed(() => setting.value?.applications.find(a => a.id === request?.id) ?? null);
const changes = computed(() => (before.value && request ? applicationChanges(before.value, request) : []));
const labels = computed<Record<ApplicationChange['what'], string>>(() => ({
	name: t('Name'), keys: t('Public keys'), origins: t('Addresses of the pages'), targets: t('Ports on the devices'), path: t('How the data goes'),
}));
const textOf = (what: ApplicationChange['what'], x: string) => (what === 'path' ? pathLabel(x as Path) : x);
const risky = computed(() => [...new Set((request?.targets ?? []).map(riskyPort).filter(Boolean))]);
const facts = computed(() => (request
	? [
			...((orgs.value?.length ?? 0) < 2 && current.value ? [{ label: t('Organization'), values: [current.value.name] }] : []),
			{ label: labels.value.origins, values: request.origins, mono: true },
			{ label: labels.value.targets, values: request.targets, mono: true },
			{ label: labels.value.path, values: [pathLabel(request.path)] },
			{ label: labels.value.keys, values: request.keys.map(k => `${k.id}: ${k.key}`), mono: true },
		] as { label: string; values: string[]; mono?: boolean }[]
	: []));

const change = async (id: unknown) => {
	keepApplicationRequest(raw);
	try {
		await switchTo(String(id), CONNECT_APPLICATION_PATH);
	}
	catch (e) {
		error.value = apiErrorMessage(e);
	}
};

const finish = (answer: 'approved' | 'declined') => {
	done.value = answer;
	// The organization's ID is in the address for its pages: /api/v1/direct/<id>/connect.
	const organization = answer === 'approved' ? /\/direct\/([^/]+)\//.exec(setting.value?.path ?? '')?.[1] ?? '' : '';
	back.value = request ? returnLink(request, decodeURIComponent(organization)) : '';
	if (back.value) window.location.assign(back.value);
};
const approve = async () => {
	if (!request || busy.value) return;
	busy.value = true;
	error.value = '';
	try {
		setting.value = await $api.direct.approveApplication(request);
		finish('approved');
	}
	catch (e) {
		error.value = t('Couldn’t approve the application: {error}', { error: apiErrorMessage(e) });
	}
	finally {
		busy.value = false;
	}
};
</script>
