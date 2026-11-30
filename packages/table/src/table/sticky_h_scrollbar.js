import React, { useRef, useState, useEffect, useCallback } from 'react'
import PropTypes from 'prop-types'

const MIN_THUMB = 24

/**
 * 置底常驻横向滚动条（DOM 自绘，Win/Mac 一致常显，不受 macOS overlay 自动隐藏影响）。
 * 由调用方控制渲染时机：无数据 / 无横向溢出时不渲染（组件内部也会折叠高度兜底）。
 * scrollTargets：需要读写 scrollLeft 的节点（表体 rt-table / 吸顶表头 wrap 等）。
 */
const StickyHScrollbar = ({ totalWidth, scrollTargets }) => {
  const trackRef = useRef(null)
  const draggingRef = useRef(null)
  const [thumb, setThumb] = useState({
    width: 0,
    left: 0,
    visible: false
  })

  const getTargets = useCallback(() => {
    const list =
      typeof scrollTargets === 'function' ? scrollTargets() : scrollTargets
    return (list || []).filter(Boolean)
  }, [scrollTargets])

  const updateFromScroll = useCallback(() => {
    const track = trackRef.current
    const target = getTargets()[0]
    if (!track || !target) return

    const viewW = target.clientWidth
    const contentW = Math.max(target.scrollWidth, totalWidth || 0)

    // 无横向溢出：折叠高度，不展示
    if (!viewW || contentW <= viewW + 1) {
      setThumb(prev =>
        prev.visible ? { width: 0, left: 0, visible: false } : prev
      )
      return
    }

    // display:none 会让 trackW=0 导致滑块永远算不出，改用高度折叠
    const trackW = track.clientWidth || viewW
    if (!trackW) return

    const thumbW = Math.max(MIN_THUMB, (viewW / contentW) * trackW)
    const maxScroll = contentW - viewW
    const maxThumb = Math.max(trackW - thumbW, 0)
    const left =
      maxScroll <= 0 ? 0 : (target.scrollLeft / maxScroll) * maxThumb

    setThumb({ width: thumbW, left, visible: true })
  }, [getTargets, totalWidth])

  const setScrollLeft = useCallback(
    next => {
      getTargets().forEach(el => {
        if (el.scrollLeft !== next) {
          el.scrollLeft = next
        }
      })
      updateFromScroll()
    },
    [getTargets, updateFromScroll]
  )

  useEffect(() => {
    let cancelled = false
    let ro = null
    let bound = []

    const unbind = () => {
      bound.forEach(t =>
        t.removeEventListener('scroll', updateFromScroll, false)
      )
      bound = []
      if (ro) {
        ro.disconnect()
        ro = null
      }
    }

    const bind = () => {
      if (cancelled) return
      unbind()
      bound = getTargets()
      if (!bound.length) return
      bound.forEach(t => t.addEventListener('scroll', updateFromScroll, false))
      if (typeof ResizeObserver !== 'undefined') {
        ro = new ResizeObserver(updateFromScroll)
        if (trackRef.current) ro.observe(trackRef.current)
        bound.forEach(t => ro.observe(t))
      }
      updateFromScroll()
    }

    // ref 首帧可能为空，rAF + 短延迟补绑
    bind()
    const raf = requestAnimationFrame(bind)
    const timer = setTimeout(bind, 50)
    window.addEventListener('resize', updateFromScroll)

    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
      clearTimeout(timer)
      unbind()
      window.removeEventListener('resize', updateFromScroll)
    }
  }, [getTargets, updateFromScroll, totalWidth])

  const onThumbPointerDown = e => {
    e.preventDefault()
    e.stopPropagation()
    const target = getTargets()[0]
    const track = trackRef.current
    if (!target || !track) return

    const maxScroll = target.scrollWidth - target.clientWidth
    draggingRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startScroll: target.scrollLeft,
      trackW: track.clientWidth,
      thumbW: thumb.width,
      maxScroll
    }

    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch (err) {
      // ignore
    }
  }

  const onThumbPointerMove = e => {
    const d = draggingRef.current
    if (!d || d.pointerId !== e.pointerId) return
    const maxThumb = d.trackW - d.thumbW
    if (maxThumb <= 0 || d.maxScroll <= 0) return
    const delta = e.clientX - d.startX
    const next = d.startScroll + (delta / maxThumb) * d.maxScroll
    setScrollLeft(Math.max(0, Math.min(d.maxScroll, next)))
  }

  const onThumbPointerUp = e => {
    const d = draggingRef.current
    if (!d || d.pointerId !== e.pointerId) return
    draggingRef.current = null
    try {
      e.currentTarget.releasePointerCapture(e.pointerId)
    } catch (err) {
      // ignore
    }
  }

  const onTrackPointerDown = e => {
    if (e.target !== trackRef.current) return
    const target = getTargets()[0]
    const track = trackRef.current
    if (!target || !track) return

    const rect = track.getBoundingClientRect()
    const clickX = e.clientX - rect.left
    const trackW = track.clientWidth
    const thumbW = thumb.width
    const maxScroll = target.scrollWidth - target.clientWidth
    const maxThumb = trackW - thumbW
    if (maxScroll <= 0 || maxThumb <= 0) return

    const next = ((clickX - thumbW / 2) / maxThumb) * maxScroll
    setScrollLeft(Math.max(0, Math.min(maxScroll, next)))
  }

  return (
    <div
      className='gm-react-table-h-scrollbar'
      aria-hidden={!thumb.visible}
      style={
        thumb.visible
          ? undefined
          : { height: 0, padding: 0, border: 'none', overflow: 'hidden' }
      }
    >
      <div
        ref={trackRef}
        className='gm-react-table-h-scrollbar-track'
        onPointerDown={onTrackPointerDown}
      >
        <div
          className='gm-react-table-h-scrollbar-thumb'
          style={{
            width: thumb.width,
            transform: `translateX(${thumb.left}px)`
          }}
          onPointerDown={onThumbPointerDown}
          onPointerMove={onThumbPointerMove}
          onPointerUp={onThumbPointerUp}
          onPointerCancel={onThumbPointerUp}
        />
      </div>
    </div>
  )
}

StickyHScrollbar.propTypes = {
  totalWidth: PropTypes.number,
  scrollTargets: PropTypes.oneOfType([PropTypes.array, PropTypes.func])
}

export default StickyHScrollbar
