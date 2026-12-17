<template>
	<!-- A saved shared drive. Its password is never shown. -->
	<SourceCard
		:title="share.title"
		:description="credential.label || 'Shared drive'"
		:active="active"
		@map="$emit('map')"
	>
		<template
			v-if="canManage"
			#menu
		>
			<SettingsRowActions
				class="-mr-2 -mt-1.5"
				:items="actions"
				:label="`Actions for ${share.title}`"
			/>
		</template>
		<ul class="flex flex-col gap-1.5 text-xs text-app-text-3">
			<li
				v-for="fact in facts"
				:key="fact.text"
				class="flex items-start gap-[7px]"
			>
				<component
					:is="fact.icon"
					class="mt-px h-3.5 w-3.5 shrink-0"
					aria-hidden="true"
				/>
				<span class="min-w-0 [overflow-wrap:anywhere]">{{ fact.text }}</span>
			</li>
		</ul>
	</SourceCard>
</template>

<script setup lang="ts">
import { Eye, Lock, Pencil, Trash2, Users } from 'lucide-vue-next';
import SourceCard from '~/components/drives/SourceCard.vue';
import { accountName } from '~/utils/credentials';
import type { SavedShare } from '~/utils/drives';

const props = defineProps<{ share: SavedShare; active: boolean; canManage: boolean }>();
const emit = defineEmits<{ (e: 'map' | 'edit' | 'delete'): void }>();

const credential = computed(() => props.share.credential);
const facts = computed(() => {
	const c = credential.value;
	return [
		{ icon: Lock, text: `Signs in as ${accountName(c)}, ${c.secret_kind === 'none' ? 'asks for the password' : 'password hidden'}` },
		...(c.settings.read_only ? [{ icon: Eye, text: 'Read only for everyone who maps it' }] : []),
		...(c.required_group ? [{ icon: Users, text: `Only for members of ${c.required_group}` }] : []),
	];
});
const actions = [
	{ label: 'Edit', icon: Pencil, action: () => emit('edit') },
	{ label: 'Delete', icon: Trash2, danger: true, action: () => emit('delete') },
];
</script>
