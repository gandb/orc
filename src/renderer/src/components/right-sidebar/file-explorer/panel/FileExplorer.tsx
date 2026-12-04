import React, { useCallback, useMemo } from 'react'
import { useAppStore } from '@/store/index'
import { basename } from '@/lib/path'
import { directoryConversationId } from '../../../../../../shared/workspace/identity/directory-conversation-id'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../../shared/execution-host/execution-host'
import { cn } from '@/lib/class-names'
import { getVisibleFileExplorerWorktreePath } from '../navigation/file-explorer-reset'
import { FileExplorerBackgroundMenu } from './FileExplorerBackgroundMenu'
import { FileExplorerFilesTreePane } from '../tree/FileExplorerFilesTreePane'
import { FileExplorerNameFilter } from './FileExplorerNameFilter'
import { FileExplorerQueryStrip } from './FileExplorerQueryStrip'
import { FileExplorerToolbar } from './FileExplorerToolbar'
import { SearchFilters } from '../content-search/SearchFilters'
import { SearchQueryRow } from '../content-search/SearchQueryRow'
import { SearchResultsPane } from '../content-search/SearchResultsPane'
import { useFileSearchPanel } from '../content-search/useFileSearchPanel'
import {
  getNameFilterCollapsedPathsAfterExpand,
  getNextNameFilterCollapsedPaths
} from '../tree/file-explorer-name-filter-projection'
import { useFileExplorerManualRefresh } from './useFileExplorerManualRefresh'
import { useFileExplorerTree } from '../tree/useFileExplorerTree'
import { useFileExplorerSelection } from '../selection/useFileExplorerSelection'
import { useFileExplorerVisibleRowProjection } from '../tree/useFileExplorerVisibleRowProjection'
import { useFileExplorerBackgroundMenu } from './use-file-explorer-background-menu'
import { useFileExplorerNameFilter } from './use-file-explorer-name-filter'
import { useFileExplorerTreePaneState } from '../tree/use-file-explorer-tree-pane-state'
import { useTranslate } from '@/i18n/use-translate'

function FileExplorerFiles({ directory }: { directory: string }): React.JSX.Element {
  const activeWorktreeId = directoryConversationId(directory)
  const explorerView = useAppStore((s) => s.rightSidebarExplorerView)
  const setRightSidebarExplorerView = useAppStore((s) => s.setRightSidebarExplorerView)
  const searchPanel = useFileSearchPanel(explorerView, { id: activeWorktreeId, path: directory })
  const activeExpandedDirs = useAppStore((s) =>
    activeWorktreeId ? s.expandedDirs[activeWorktreeId] : undefined
  )
  const collapseAllDirs = useAppStore((s) => s.collapseAllDirs)
  const activeFileId = useAppStore((s) => s.activeFileIdByWorktree[activeWorktreeId] ?? null)
  const openFiles = useAppStore((s) => s.openFiles)
  const rightSidebarOpen = useAppStore((s) => s.rightSidebarOpen)
  const showDotfiles = useAppStore((s) =>
    activeWorktreeId ? (s.showDotfilesByWorktree[activeWorktreeId] ?? true) : true
  )
  const toggleShowDotfilesForWorktree = useAppStore((s) => s.toggleShowDotfilesForWorktree)

  const isFilesViewActive = explorerView === 'files'
  const visibleFilesWorktreePath = getVisibleFileExplorerWorktreePath({
    explorerView,
    rightSidebarOpen,
    worktreePath: directory
  })
  const expanded = useMemo(() => activeExpandedDirs ?? new Set<string>(), [activeExpandedDirs])

  const tree = useFileExplorerTree(directory, expanded, activeWorktreeId)
  const {
    nameFilterQuery,
    setNameFilterQuery,
    nameFilterCollapsedPaths,
    setNameFilterCollapsedPaths,
    hasNameFilter,
    nameFilterFiles,
    nameFilterSource,
    handleClearNameFilter
  } = useFileExplorerNameFilter({ isFilesViewActive, activeWorktreeId })

  const { rowProjection, ignoredByRelativePath, nameFilterExpandedPaths } =
    useFileExplorerVisibleRowProjection(
      activeWorktreeId,
      visibleFilesWorktreePath,
      tree.dirCache,
      expanded,
      false,
      showDotfiles,
      nameFilterSource,
      hasNameFilter ? nameFilterCollapsedPaths : null,
      visibleFilesWorktreePath
    )
  const rowExpandedPaths = useMemo(
    () =>
      hasNameFilter
        ? nameFilterExpandedPaths
        : nameFilterExpandedPaths.size > 0
          ? new Set([...expanded, ...nameFilterExpandedPaths])
          : expanded,
    [expanded, hasNameFilter, nameFilterExpandedPaths]
  )
  const visibleRowCount = rowProjection.getVisibleCount()
  const manualRefresh = useFileExplorerManualRefresh(tree.refreshTree)
  const canCollapseAll = isFilesViewActive && !hasNameFilter && expanded.size > 0
  const handleCollapseAll = useCallback(() => {
    if (!activeWorktreeId || !isFilesViewActive || hasNameFilter) {
      return
    }
    collapseAllDirs(activeWorktreeId)
  }, [activeWorktreeId, collapseAllDirs, hasNameFilter, isFilesViewActive])
  const handleToggleDotfiles = useCallback(() => {
    if (activeWorktreeId) {
      toggleShowDotfilesForWorktree(activeWorktreeId)
    }
  }, [activeWorktreeId, toggleShowDotfilesForWorktree])
  const isMac = useMemo(() => navigator.userAgent.includes('Mac'), [])
  const selection = useFileExplorerSelection(rowProjection, isMac, LOCAL_EXECUTION_HOST_ID)
  const selectedNode = selection.selectedPath
    ? rowProjection.getRowByPath(selection.selectedPath)
    : null
  const handleToggleNameFilterDir = useCallback(
    (_worktreeId: string, dirPath: string) => {
      setNameFilterCollapsedPaths((current) =>
        getNextNameFilterCollapsedPaths(current, dirPath, rowExpandedPaths.has(dirPath))
      )
    },
    [rowExpandedPaths, setNameFilterCollapsedPaths]
  )
  const handleExpandNameFilterDir = useCallback(
    (dirPath: string) => {
      setNameFilterCollapsedPaths((current) =>
        getNameFilterCollapsedPathsAfterExpand(current, dirPath)
      )
    },
    [setNameFilterCollapsedPaths]
  )
  // Keep effects above the null-path return so transient missing ownership cannot reset cache guards or SSH generations.
  const paneState = useFileExplorerTreePaneState({
    activeWorktreeId,
    activeRepo: null,
    worktreePath: directory,
    visibleFilesWorktreePath,
    displayRootPath: directory,
    effectiveExpanded: expanded,
    expanded,
    activeFileId,
    openFiles,
    hasNameFilter,
    setNameFilterQuery,
    handleToggleNameFilterDir,
    tree,
    selection,
    selectedNode,
    rowProjection,
    rowExpandedPaths,
    visibleRowCount,
    pathOwner: LOCAL_EXECUTION_HOST_ID
  })
  const { inlineInputState, rowScrolling } = paneState
  const {
    bgMenuOpen,
    setBgMenuOpen,
    bgMenuPoint,
    handleExplorerBackgroundContextMenuCapture,
    handleExplorerBackgroundDoubleClick
  } = useFileExplorerBackgroundMenu({
    worktreePath: directory,
    displayDepth: 0,
    inlineInput: inlineInputState.inlineInput,
    startNew: inlineInputState.startNew
  })

  return (
    <>
      <div
        ref={rowScrolling.setExplorerShellRef}
        data-orca-explorer-shell
        data-selected-folder-relative-path={
          selectedNode?.isDirectory ? selectedNode.relativePath : undefined
        }
        className="flex min-h-0 flex-1 flex-col"
      >
        <FileExplorerToolbar
          repoName={basename(directory) || directory}
          worktreePath={directory}
          workspaceId={activeWorktreeId}
          refresh={manualRefresh}
          canRefresh={isFilesViewActive}
          canCollapseAll={canCollapseAll}
          onCollapseAll={handleCollapseAll}
          showGitIgnoredFilesToggle={false}
          showGitIgnoredFiles={false}
          onToggleGitIgnoredFiles={NO_ACTION}
          showDotfiles={showDotfiles}
          onToggleDotfiles={handleToggleDotfiles}
        />
        <FileExplorerQueryStrip view={explorerView} onSelectView={setRightSidebarExplorerView}>
          {/* Keep query rows mounted to preserve input selection when switching modes. */}
          <div className="relative min-h-8">
            <div hidden={explorerView !== 'files'}>
              <FileExplorerNameFilter
                query={nameFilterQuery}
                loading={nameFilterFiles.loading}
                onQueryChange={setNameFilterQuery}
                onClear={handleClearNameFilter}
              />
            </div>
            <div hidden={explorerView !== 'search'}>
              <SearchQueryRow {...searchPanel.queryRowProps} />
            </div>
            <div hidden={explorerView !== 'search'}>
              <SearchFilters key={activeWorktreeId} {...searchPanel.filtersProps} />
            </div>
          </div>
        </FileExplorerQueryStrip>
        {/* Layer Files/Contents in one body slot to retain heavy virtualized panes at full height. */}
        <div className="relative min-h-0 flex-1 overflow-hidden">
          <FileExplorerFilesTreePane
            displayRootPath={directory}
            activeRepo={null}
            worktreePath={directory}
            explorerView={explorerView}
            activeFileId={activeFileId}
            hasNameFilter={hasNameFilter}
            nameFilterSource={nameFilterSource}
            nameFilterFiles={nameFilterFiles}
            handleExpandNameFilterDir={handleExpandNameFilterDir}
            tree={tree}
            selection={selection}
            paneState={paneState}
            rowProjection={rowProjection}
            ignoredByRelativePath={ignoredByRelativePath}
            rowExpandedPaths={rowExpandedPaths}
            visibleRowCount={visibleRowCount}
            handleExplorerBackgroundContextMenuCapture={handleExplorerBackgroundContextMenuCapture}
            handleExplorerBackgroundDoubleClick={handleExplorerBackgroundDoubleClick}
          />
          <div
            className={cn(
              'absolute inset-0 flex min-h-0 flex-col',
              explorerView !== 'search' && 'pointer-events-none invisible'
            )}
          >
            <SearchResultsPane {...searchPanel.resultsProps} />
          </div>
        </div>
      </div>

      <FileExplorerBackgroundMenu
        open={bgMenuOpen}
        onOpenChange={setBgMenuOpen}
        point={bgMenuPoint}
        worktreePath={directory}
        displayDepth={0}
        onStartNew={inlineInputState.startNew}
      />
    </>
  )
}

const NO_ACTION = (): void => {}

function FileExplorer({ directory }: { directory: string | null }): React.JSX.Element {
  const t = useTranslate()
  return directory ? (
    <FileExplorerFiles key={directory} directory={directory} />
  ) : (
    <div className="flex h-full items-center justify-center px-4 text-center text-xs text-muted-foreground">
      {t(
        'auto.components.right.sidebar.FileExplorer.directory.empty',
        'Open a folder to browse files'
      )}
    </div>
  )
}

export default React.memo(FileExplorer)
