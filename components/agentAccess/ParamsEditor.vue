<!-- A script tool's parameters: typed values the agent gives, set as variables in front of the pinned script. -->
<template>
	<fieldset class="flex flex-col gap-3">
		<legend class="st-label mb-1.5">
			Parameters
		</legend>
		<p class="st-help -mt-0.5">
			The agent fills these in. Each is a variable for the script, named <code class="font-mono">PROCY_PARAM_</code>
			and the name in capitals. The values, hidden ones too, are in the device’s job history and process list, so never
			use parameters for secrets. Quoting keeps a value from running as code, not from being read as an option
			(<code class="font-mono">--force</code>) or a path (<code class="font-mono">..</code>, and
			<code class="font-mono">\</code> for cmd): give each a pattern that allows only what the script expects.
		</p>
		<p
			v-if="!model.length"
			class="text-sm text-app-text-3"
		>
			No parameters: the script always runs the same way.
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
					>Name</label>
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
						In the script: <code class="font-mono">{{ paramVariable(p.name) }}</code>
					</p>
				</div>
				<div class="st-field">
					<label
						class="st-label"
						:for="`param-type-${i}`"
					>Type</label>
					<select
						:id="`param-type-${i}`"
						v-model="p.type"
						class="st-ctl"
					>
						<option value="string">
							Text
						</option>
						<option value="integer">
							Whole number
						</option>
						<option value="boolean">
							Yes or no
						</option>
						<option value="enum">
							One of a list
						</option>
					</select>
				</div>
			</div>
			<div class="st-field">
				<label
					class="st-label"
					:for="`param-desc-${i}`"
				>Description for the agent</label>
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
					>Longest length <span class="font-normal text-app-text-3">(0 = no limit)</span></label>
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
					>Pattern <span class="font-normal text-app-text-3">(optional)</span></label>
					<input
						:id="`param-pattern-${i}`"
						v-model="p.pattern"
						class="st-ctl font-mono"
						type="text"
						autocomplete="off"
						placeholder="^[a-z0-9-]+$"
					>
					<p class="st-help">
						A regular expression the whole value must match.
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
					>Smallest <span class="font-normal text-app-text-3">(optional)</span></label>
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
					>Largest <span class="font-normal text-app-text-3">(optional)</span></label>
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
				>Values <span class="font-normal text-app-text-3">(one per line)</span></label>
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
					Required
				</label>
				<label class="flex items-center gap-2 text-sm text-app-text">
					<input
						v-model="p.sensitive"
						type="checkbox"
						class="st-check"
					>
					Hide from approvers, the activity and the audit log
				</label>
				<div class="flex-1" />
				<AppButton
					variant="danger"
					size="sm"
					:aria-label="`Remove parameter ${p.name || i + 1}`"
					@click="model = model.filter((_, j) => j !== i)"
				>
					Remove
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
				Add parameter
			</AppButton>
		</div>
	</fieldset>
</template>

<script setup lang="ts">
import { Plus } from 'lucide-vue-next';
import { newParam, paramProblems, paramVariable, type ToolParam } from '~/utils/agentAccess';

const model = defineModel<ToolParam[]>({ required: true });
const problems = computed(() => paramProblems(model.value));

const numberOrNull = (v: string): number | null => (v.trim() === '' || !Number.isFinite(Number(v)) ? null : Number(v));
</script>
