<!--
	Confirms lowering the public ports setting: what closes now, what won't start, and who used public ports in the last
	30 days (the impact of GET /organization/public-ports/impact). The change is sent with the impact's etag; when the
	server answers that something changed, the new list is shown here and confirmed again.
-->
<template>
	<Modal
		:model-value="modelValue"
		:title="t('Change public ports to “{mode}”?', { mode: MODE_TEXT[to].label })"
		:ok-text="saving ? t('Changing…') : t('Change to “{mode}”', { mode: MODE_TEXT[to].label })"
		:cancel-text="t('Cancel')"
		:show-cancel="true"
		:ok-disabled="loading || saving || !impact"
		@update:model-value="value => emit('update:modelValue', value)"
		@ok="emit('confirm')"
	>
		<div class="flex flex-col gap-4 text-sm text-app-text-2">
			<p
				v-if="changed"
				role="alert"
				class="flex items-start gap-2 rounded-[10px] border border-app-warn/40 bg-app-warn-bg p-3 font-medium text-app-warn"
			>
				<TriangleAlert
					class="mt-0.5 h-4 w-4 shrink-0"
					aria-hidden="true"
				/>
				{{ t('Something changed since you opened this. Check the list again.') }}
			</p>

			<p
				v-if="loading"
				role="status"
				class="flex items-center gap-2.5"
			>
				<LoaderCircle
					class="h-5 w-5 flex-none animate-spin text-app-text-3"
					aria-hidden="true"
				/>
				{{ t('Finding what this changes…') }}
			</p>
			<template v-else-if="impact">
				<p v-if="!groups.length">
					{{ t('No open tunnel, saved tunnel or device uses a public port that “{mode}” doesn’t allow, and nobody opened one in the last 30 days.', { mode: MODE_TEXT[to].label }) }}
				</p>
				<template v-else>
					<p>
						{{ t('Tunnels that “{mode}” doesn’t allow close at once, with their open connections.', { mode: MODE_TEXT[to].label }) }}
					</p>
					<section
						v-for="group in groups"
						:key="group.id"
						:aria-labelledby="`${uid}-${group.id}`"
						class="flex flex-col gap-1.5"
					>
						<h4
							:id="`${uid}-${group.id}`"
							class="text-[13px] font-semibold text-app-text"
						>
							{{ group.title }} ({{ group.rows.length }})
						</h4>
						<ul class="flex flex-col rounded-[10px] border border-app-border">
							<li
								v-for="(row, i) in group.rows"
								:key="row.key"
								:class="['flex flex-col px-3 py-2', i ? 'border-t border-app-border-subtle' : '']"
							>
								<span class="break-words font-medium text-app-text">{{ row.main }}</span>
								<span
									v-if="row.detail"
									class="text-[13px] text-app-text-3"
								>{{ row.detail }}</span>
							</li>
						</ul>
					</section>
				</template>
				<ul
					v-if="to === 'off'"
					class="flex list-disc flex-col gap-1 pl-5 text-[13px] text-app-text-3"
				>
					<li>{{ t('People connect with procy or the website: procy forward, ssh, rdp and mount keep working.') }}</li>
					<li
						v-for="note in portsOffNotes()"
						:key="note"
					>
						{{ note }}
					</li>
				</ul>
				<p class="text-[13px] text-app-text-3">
					{{ t('The change is written to the audit log.') }}
				</p>
			</template>

			<p
				v-if="error"
				role="alert"
				class="rounded-[10px] bg-app-danger-bg p-3 text-app-danger"
			>
				{{ error }}
			</p>
		</div>
	</Modal>
</template>

<script setup lang="ts">
import { LoaderCircle, TriangleAlert } from 'lucide-vue-next';
import Modal from '~/components/Modal.vue';
import { t } from '~/utils/i18n';
import { impactGroups, MODE_TEXT, portsOffNotes, type PortsImpact, type PortsMode } from '~/utils/publicPorts';

const props = defineProps<{
	modelValue: boolean;
	to: PortsMode;
	impact: PortsImpact | null;
	loading: boolean;
	saving: boolean;
	/** The server's impact differed from the one shown. */
	changed: boolean;
	error: string;
}>();
const emit = defineEmits<{
	(e: 'update:modelValue', value: boolean): void;
	(e: 'confirm'): void;
}>();

const uid = useId();
const groups = computed(() => (props.impact ? impactGroups(props.impact) : []));
</script>
