<template>
  <div class="culture-page">
    <!-- 姓氏 + 地区名片 -->
    <div class="culture-hero" v-if="family.surname || family.region">
      <div class="hero-surname" v-if="family.surname">
        <span class="surname-big">{{ family.surname }}</span>
        <span class="surname-label">氏</span>
      </div>
      <div class="hero-region" v-if="family.region">
        <el-icon><LocationFilled /></el-icon> {{ family.region }}
      </div>
    </div>

    <!-- 始迁祖渊源 -->
    <div class="founding-section" v-if="family.founding_ancestor || family.migrated_from">
      <div class="founding-hero">
        <div class="founding-icon">🧭</div>
        <div class="founding-body">
          <div class="founding-title">始迁祖渊源</div>
          <div class="founding-line" v-if="family.founding_ancestor">
            始祖 <strong>{{ family.founding_ancestor }}</strong>
            <span v-if="family.migrated_from"> 自 {{ family.migrated_from }} 迁来</span>
            <span v-if="family.migration_time">，时值 {{ family.migration_time }}</span>
          </div>
          <div class="founding-line" v-if="!family.founding_ancestor && family.migrated_from">
            迁出地：{{ family.migrated_from }}
            <span v-if="family.migration_time">（{{ family.migration_time }}）</span>
          </div>
        </div>
      </div>
    </div>

    <!-- 字辈谱 -->
    <div class="generation-section" v-if="family.generation_poem">
      <div class="generation-scroll">
        <div class="generation-label">📜 字辈谱 · 辈分排行诗</div>
        <div class="generation-text">{{ family.generation_poem }}</div>
        <div class="generation-sub">凡我族人，依字辈命名，以明长幼尊卑，传承有序</div>
      </div>
    </div>

    <!-- 家族介绍 -->
    <el-card shadow="never" class="mb-16 culture-card">
      <template #header>
        <div class="card-header"><span>🏛️ 家族介绍</span></div>
      </template>
      <div class="culture-body" v-if="family.introduction">{{ family.introduction }}</div>
      <el-empty v-else description="暂无家族介绍，族长可以在家族设置中完善" :image-size="80" />
    </el-card>

    <!-- 历史渊源 -->
    <el-card shadow="never" class="mb-16 culture-card">
      <template #header>
        <div class="card-header"><span>📖 历史渊源</span></div>
      </template>
      <div class="culture-body" v-if="family.history">{{ family.history }}</div>
      <el-empty v-else description="暂无历史渊源记载" :image-size="80" />
    </el-card>

    <!-- 发展过程 -->
    <el-card shadow="never" class="mb-16 culture-card">
      <template #header>
        <div class="card-header"><span>🌱 发展过程</span></div>
      </template>
      <div class="culture-body" v-if="family.development">{{ family.development }}</div>
      <el-empty v-else description="暂无发展过程记录" :image-size="80" />
    </el-card>

    <!-- 族规族训 -->
    <el-card shadow="never" class="culture-card">
      <template #header>
        <div class="card-header"><span>📜 族规族训</span></div>
      </template>
      <div class="culture-body rules-body" v-if="family.family_rules">{{ family.family_rules }}</div>
      <el-empty v-else description="暂无族规族训" :image-size="80">
        <template #description>
          <div>
            <p>暂无族规族训</p>
            <p style="font-size:12px;color:#c0c4cc">族规族训是家族的精神传承，可在家族设置中编写</p>
          </div>
        </template>
      </el-empty>
    </el-card>
  </div>
</template>

<script setup>
import { LocationFilled } from '@element-plus/icons-vue'

defineProps({
  family: Object,
  myMember: Object,
  refreshFamily: Function,
  refreshMyMember: Function
})
</script>

<style scoped>
.culture-page { width: 100%; }
.mb-16 { margin-bottom: 16px; }

/* 始迁祖渊源 */
.founding-section {
  margin-bottom: 20px;
}
.founding-hero {
  display: flex;
  align-items: center;
  gap: 16px;
  background: linear-gradient(135deg, #f0f7ff 0%, #e8f0fe 100%);
  border: 1px solid #c4d5e8;
  border-radius: 12px;
  padding: 20px 24px;
}
.founding-icon {
  font-size: 36px;
  flex-shrink: 0;
}
.founding-body {
  flex: 1;
}
.founding-title {
  font-size: 14px;
  font-weight: 600;
  color: #5c4033;
  margin-bottom: 6px;
}
.founding-line {
  font-size: 15px;
  color: #303133;
  line-height: 1.8;
}
.founding-line strong {
  color: #8b5e3c;
  font-size: 17px;
}

/* 字辈谱古籍排版 */
.generation-section {
  margin-bottom: 20px;
}
.generation-scroll {
  background: linear-gradient(180deg, #fdf8f0 0%, #fef3e0 40%, #fdf8f0 100%);
  border: 1px solid #d4c5a9;
  border-radius: 8px;
  padding: 32px 28px 20px;
  position: relative;
  box-shadow: 0 2px 8px rgba(180, 140, 80, 0.08);
}
.generation-scroll::before {
  content: '';
  position: absolute;
  top: 0; bottom: 0; left: 24px;
  width: 1px;
  background: repeating-linear-gradient(
    to bottom,
    #d4c5a9 0px,
    #d4c5a9 4px,
    transparent 4px,
    transparent 12px
  );
  opacity: 0.4;
}
.generation-label {
  text-align: center;
  font-size: 14px;
  font-weight: 600;
  color: #8b7355;
  margin-bottom: 16px;
  letter-spacing: 2px;
}
.generation-text {
  font-family: 'STKaiti', 'KaiTi', '楷体', serif;
  font-size: 22px;
  line-height: 2.4;
  color: #3e2723;
  text-align: center;
  letter-spacing: 8px;
  padding: 8px 0;
  position: relative;
}
.generation-sub {
  text-align: center;
  font-size: 12px;
  color: #b8945c;
  margin-top: 16px;
  font-family: 'STKaiti', 'KaiTi', '楷体', serif;
  letter-spacing: 1px;
}

/* 姓氏名片 */
.culture-hero {
  display: flex;
  align-items: center;
  gap: 20px;
  background: linear-gradient(135deg, #fdf6ec 0%, #fef3e0 100%);
  border: 1px solid #e8d5b0;
  border-radius: 12px;
  padding: 20px 28px;
  margin-bottom: 20px;
}
.hero-surname {
  display: flex;
  align-items: baseline;
  gap: 2px;
}
.surname-big {
  font-size: 36px;
  font-weight: 700;
  color: #8b5e3c;
  font-family: 'STKaiti', 'KaiTi', '楷体', serif;
}
.surname-label {
  font-size: 18px;
  color: #b8945c;
  font-family: 'STKaiti', 'KaiTi', '楷体', serif;
}
.hero-region {
  display: flex;
  align-items: center;
  gap: 4px;
  color: #8b7355;
  font-size: 15px;
}

.culture-card {
  border: 1px solid #ebeef5;
  transition: border-color 0.2s;
}
.culture-card:hover {
  border-color: #d4c5a9;
}

.card-header { font-weight: 600; font-size: 15px; }
.culture-body {
  color: #303133;
  line-height: 2;
  font-size: 15px;
  white-space: pre-wrap;
  padding: 8px 0;
}

.rules-body {
  background: linear-gradient(135deg, #fef9f0 0%, #fdf3e0 100%);
  border-left: 5px solid #d4a853;
  padding: 24px 28px;
  border-radius: 4px;
  font-family: 'STKaiti', 'KaiTi', '楷体', serif;
  font-size: 16px;
  line-height: 2.2;
  color: #5c4033;
  position: relative;
}
.rules-body::before {
  content: '「';
  font-size: 48px;
  color: #d4a853;
  opacity: 0.3;
  position: absolute;
  top: 8px;
  left: 10px;
}
.rules-body::after {
  content: '」';
  font-size: 48px;
  color: #d4a853;
  opacity: 0.3;
  position: absolute;
  bottom: -10px;
  right: 10px;
}
</style>
