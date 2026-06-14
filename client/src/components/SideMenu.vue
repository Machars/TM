<template>
  <el-menu
    :default-active="activePath"
    router
    background-color="#304156"
    text-color="#bfcbd9"
    active-text-color="#409EFF"
    @select="$emit('navigate')"
  >
    <!-- 回到广场 -->
    <el-menu-item index="/families">
      <el-icon><HomeFilled /></el-icon>
      <span>🏰 家族广场</span>
    </el-menu-item>
    <el-menu-item v-if="hasPerm('user:read')" index="/admin/users">
      <el-icon><User /></el-icon>
      <span>用户管理</span>
    </el-menu-item>
    <el-menu-item v-if="hasPerm('role:read')" index="/admin/roles">
      <el-icon><Avatar /></el-icon>
      <span>角色管理</span>
    </el-menu-item>
    <el-menu-item v-if="hasPerm('permission:read')" index="/admin/permissions">
      <el-icon><Lock /></el-icon>
      <span>权限管理</span>
    </el-menu-item>
    <el-sub-menu v-if="enabledMod('warehouse') && hasPerm('warehouse:read')" index="warehouse-sub">
      <template #title>
        <span>📦 仓储管理</span>
      </template>
      <el-menu-item index="/admin/warehouse/list" @click="emitNav">仓库列表</el-menu-item>
      <el-menu-item index="/admin/warehouse/brands" @click="emitNav">品牌管理</el-menu-item>
      <el-menu-item index="/admin/warehouse/categories" @click="emitNav">分类管理</el-menu-item>
      <el-menu-item index="/admin/warehouse/products" @click="emitNav">产品管理</el-menu-item>
    </el-sub-menu>
    <el-sub-menu v-if="enabledMod('purchase') && hasPerm('purchase:read')" index="purchase-sub">
      <template #title>
        <span>🛒 采购管理</span>
      </template>
      <el-menu-item index="/admin/purchase/suppliers" @click="emitNav">供应商管理</el-menu-item>
      <el-menu-item index="/admin/purchase/orders" @click="emitNav">采购订单</el-menu-item>
    </el-sub-menu>
    <el-sub-menu v-if="enabledMod('sales') && hasPerm('warehouse:read')" index="sales-sub">
      <template #title>
        <span>💰 销售管理</span>
      </template>
      <el-menu-item index="/admin/sales/orders" @click="emitNav">销售订单</el-menu-item>
    </el-sub-menu>
    <el-sub-menu v-if="enabledMod('shop')" index="shop-sub">
      <template #title>
        <span>🏪 网上商城</span>
      </template>
      <el-menu-item index="/shop" @click="emitNav">商城首页</el-menu-item>
      <el-menu-item index="/shop/cart" @click="emitNav">购物车</el-menu-item>
      <el-menu-item index="/shop/orders" @click="emitNav">我的订单</el-menu-item>
      <el-menu-item index="/shop/cs" @click="emitNav">客服中心</el-menu-item>
      <el-menu-item v-if="hasPerm('warehouse:write')" index="/admin/shop/products" @click="emitNav">商城管理</el-menu-item>
      <el-menu-item v-if="hasPerm('warehouse:write')" index="/admin/shop/cs" @click="emitNav">商城客服</el-menu-item>
    </el-sub-menu>
  </el-menu>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { User, Avatar, Lock, HomeFilled } from '@element-plus/icons-vue'
import { useUserStore } from '../stores/user'
import { enabled } from '../modules/registry'

defineEmits(['navigate'])
const route = useRoute()
const userStore = useUserStore()

const activePath = computed(() => route.path)

function hasPerm(perm) {
  return userStore.hasPermission(perm)
}
function enabledMod(name) {
  return enabled(name)
}
function emitNav() {
  // emit navigate for el-sub-menu items (router doesn't auto-emit for sub-items)
}
</script>
