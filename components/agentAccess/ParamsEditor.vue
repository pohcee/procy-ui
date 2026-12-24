<!-- A script tool's parameters: typed values the agent gives, set as variables in front of the pinned script. -->
<template>
	<fieldset class="flex flex-col gap-3">
		<legend class="st-label mb-1.5">
			{{ t('Parameters') }}
		</legend>
		<p class="st-help -mt-0.5">
			<AppRich :text="t('The agent fills these in. Each is a variable for the script, named {prefix} and the name in capitals. The values, hidden ones too, are in the device’s job history and process list, so never use parameters for secrets. Quoting keeps a value from running as code, not from being read as an option ({option}) or a path ({dots}, and {backslash} for cmd): give each a pattern that allows only what the script expects.')">
				<template #prefix>
					<code class="font-mono">PROCY_PARAM_</code>
				</template>
				<template #option>
					<code class="font-mono">--force</code>
				</template>
				<template #dots>
					<code class="font-mono">..</code>
				</template>
				<template #backslash>
					<code class="font-mono">\</code>
				</template>
			</AppRich>
		</p>
		<p
			v-if="!model.length"
			class="text-sm text-app-text-3"
		>
			{{ t('No parameters: the script always runs the same way.') }}
		</p>
		<div
			v-for="(p, i) in model"
			:key="i"
			class="flex flex-col gap-3 rounded-[10px] border border-app-border p-3"
		>
			<div class="st-grid2">
				<div class="st-field">
					<label
						class="st-label"
						:for="`param-name-${i}`"
					>{{ t('Name') }}</label>
					<input
						:id="`param-name-${i}`"
						v-model="p.name"
						class="st-ctl font-mono"
						:class="{ 'st-invalid': problems[i] }"
						type="text"
						autocomplete="off"
					>
					<p
						v-if="p.name"
						class="st-help"
					>
						<AppRich :text="t('In the script: {variable}')">
							<template #variable>
								<code class="font-mono">{{ paramVariable(p.name) }}</code>
							</template>
						</AppRich>
					</p>
				</div>
				<div class="st-field">
					<label
						class="st-label"
						:for="`param-type-${i}`"
					>{{ t('Type') }}</label>
					<select
						:id="`param-type-${i}`"
						v-model="p.type"
						class="st-ctl"
					>
						<option value="string">
							{{ t('Text') }}
						</option>
						<option value="integer">
							{{ t('Whole number') }}
						</option>
						<option value="boolean">
							{{ t('Yes or no') }}
						</option>
						<option value="enum">
							{{ t('One of a list') }}
						</option>
					</select>
				</div>
			</div>
			<div class="st-field">
				<label
					class="st-label"
					:for="`param-desc-${i}`"
				>{{ t('Description for the agent') }}</label>
				<input
					:id="`param-desc-${i}`"
					v-model="p.description"
					class="st-ctl"
					type="text"
					autocomplete="off"
				>
			</div>
			<div
				v-if="p.type === 'string'"
				class="st-grid2"
			>
				<div class="st-field">
					<label
						class="st-label"
						:for="`param-maxlen-${i}`"
					>{{ t('Longest length') }} <span class="font-normal text-app-text-3">{{ t('(0 = no limit)') }}</span></label>
					<input
						:id="`param-maxlen-${i}`"
						v-model.number="p.max_length"
						class="st-ctl"
						type="number"
						min="0"
					>
				</div>
				<div class="st-field">
					<label
						class="st-label"
						:for="`param-pattern-${i}`"
					>{{ t('Pattern') }} <span class="font-normal text-app-text-3">{{ t('(optional)') }}</span></label>
					<input
						:id="`param-pattern-${i}`"
						v-model="p.pattern"
						class="st-ctl font-mono"
						type="text"
						autocomplete="off"
						placeholder="^[a-z0-9-]+$"
					>
					<p class="st-help">
						{{ t('A regular expression the whole value must match.') }}
					</p>
				</div>
			</div>
			<div
				v-else-if="p.type === 'integer'"
				class="st-grid2"
			>
				<div class="st-field">
					<label
						class="st-label"
						:for="`param-min-${i}`"
					>{{ t('Smallest') }} <span class="font-normal text-app-text-3">{{ t('(optional)') }}</span></label>
					<input
						:id="`param-min-${i}`"
						:value="p.min ?? ''"
						class="st-ctl"
						type="number"
						@input="p.min = numberOrNull(($event.target as HTMLInputElement).value)"
					>
				</div>
				<div class="st-field">
					<label
						class="st-label"
						:for="`param-max-${i}`"
					>{{ t('Largest') }} <span class="font-normal text-app-text-3">{{ t('(optional)') }}</span></label>
					<input
						:id="`param-max-${i}`"
						:value="p.max ?? ''"
						class="st-ctl"
						type="number"
						@input="p.max = numberOrNull(($event.target as HTMLInputElement).value)"
					>
				</div>
			</div>
			<div
				v-else-if="p.type === 'enum'"
				class="st-field"
			>
				<label
					class="st-label"
					:for="`param-values-${i}`"
				>{{ t('Values') }} <span class="font-normal text-app-text-3">{{ t('(one per line)') }}</span></label>
				<textarea
					:id="`param-values-${i}`"
					:value="p.values.join('\n')"
					class="st-ctl"
					rows="3"
					@input="p.values = ($event.target as HTMLTextAreaElement).value.split('\n')"
				/>
			</div>
			<div class="flex flex-wrap items-center gap-x-5 gap-y-2">
				<label class="flex items-center gap-2 text-sm text-app-text">
					<input
						v-model="p.required"
						type="checkbox"
						class="st-check"
					>
					{{ t('Required') }}
				</label>
				<label class="flex items-center gap-2 text-sm text-app-text">
					<input
						v-model="p.sensitive"
						type="checkbox"
						class="st-check"
					>
					{{ t('Hide from approvers, the activity and the audit log') }}
				</label>
				<div class="flex-1" />
				<AppButton
					variant="danger"
					size="sm"
					:aria-label="t('Remove parameter {name}', { name: p.name || String(i + 1) })"
					@click="model = model.filter((_, j) => j !== i)"
				>
					{{ t('Remove') }}
				</AppButton>
			</div>
			<p
				v-if="problems[i]"
				class="st-error"
			>
				{{ problems[i] }}
			</p>
		</div>
		<div>
			<AppButton
				variant="secondary"
				size="sm"
				@click="model = [...model, newParam()]"
			>
				<Plus
					class="h-4 w-4"
					aria-hidden="true"
				/>
				{{ t('Add parameter') }}
			</AppButton>
		</div>
	</fieldset>
</template>

<script setup lang="ts">
import { Plus } from 'lucide-vue-next';
import { newParam, paramProblems, paramVariable, type ToolParam } from '~/utils/agentAccess';
import { t } from '~/utils/i18n';

const model = defineModel<ToolParam[]>({ required: true });
const problems = computed(() => paramProblems(model.value));

const numberOrNull = (v: string): number | null => (v.trim() === '' || !Number.isFinite(Number(v)) ? null : Number(v));
</script>
