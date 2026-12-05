import React, { useState, useEffect } from 'react';
import { Button } from './ui/button';
import { Card } from './ui/card';
import { Avatar, AvatarFallback } from './ui/avatar';
import { Input } from './ui/input';
import { ArrowLeft, Plus, DollarSign, Clock, User, ChevronDown, ChevronRight, Users, Trash2, Save, Check, Loader2, CheckCheck, Pencil, Undo2, AlertTriangle } from 'lucide-react';
import { Game, Player, RebuyTransaction } from '../App';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from './ui/dialog';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from './ui/collapsible';
import { Label } from './ui/label';

// Utility function to extract unique players from past games, excluding demo games
const getUniquePlayersFromPastGames = (): { id: string; name: string; avatar?: string }[] => {
  try {
    const savedPastGames = localStorage.getItem('pastGames');
    if (!savedPastGames) return [];
    
    const pastGames: Game[] = JSON.parse(savedPastGames);
    
    // Filter out demo games (games with id '1' or '2')
    const nonDemoGames = pastGames.filter(game => game.id !== '1' && game.id !== '2');
    
    // Extract all players from non-demo games
    const allPlayers = nonDemoGames.flatMap(game => 
      game.players.map(player => ({
        id: player.id,
        name: player.name,
        avatar: player.avatar
      }))
    );
    
    // Remove duplicates based on player name (case-insensitive)
    const uniquePlayers = allPlayers.filter((player, index, self) => 
      index === self.findIndex(p => p.name.toLowerCase() === player.name.toLowerCase())
    );
    
    return uniquePlayers;
  } catch (error) {
    console.error('Error loading players from past games:', error);
    return [];
  }
};

// Utility function to get available players from past games (excluding those already in current game)
const getAvailablePastPlayers = (currentPlayers: Player[]): { id: string; name: string; avatar?: string }[] => {
  const allPastPlayers = getUniquePlayersFromPastGames();
  
  // Filter out players who are already in the current game
  return allPastPlayers.filter(pastPlayer => 
    !currentPlayers.some(currentPlayer => 
      currentPlayer.name.toLowerCase() === pastPlayer.name.toLowerCase()
    )
  );
};

const CHIPS: { value: number; className: string }[] = [
  { value: 100, className: 'chip-100' },
  { value: 5, className: 'chip-5' },
  { value: 50, className: 'chip-50' },
  { value: 2, className: 'chip-2' },
  { value: 10, className: 'chip-10' },
  { value: 1, className: 'chip-1' },
];

const chipsFromAmount = (amount: number): Record<string, string> => {
  const counts: Record<string, string> = {};
  let remaining = Math.max(0, Math.floor(amount));
  [...CHIPS]
    .sort((a, b) => b.value - a.value)
    .forEach(({ value }) => {
      const count = Math.floor(remaining / value);
      remaining -= count * value;
      counts[value] = count > 0 ? count.toString() : '';
    });
  return counts;
};

const chipTotal = (counts: Record<string, string>) =>
  CHIPS.reduce((sum, { value }) => sum + value * (parseInt(counts[value], 10) || 0), 0);

type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

interface GameInProgressProps {
  game: Game;
  onBack: () => void;
  onUpdateGame: (game: Game) => void;
  onEndGame: () => void;
  onSaveAndLeave: () => void;
  onSave: () => Promise<boolean>;
}

export function GameInProgress({ game, onBack, onUpdateGame, onEndGame, onSaveAndLeave, onSave }: GameInProgressProps) {
  const [selectedPlayerId, setSelectedPlayerId] = useState<string>('');
  const [rebuyAmount, setRebuyAmount] = useState(game.defaultRebuyAmount.toString());
  const [isRebuyDialogOpen, setIsRebuyDialogOpen] = useState(false);
  const [isActiveListOpen, setIsActiveListOpen] = useState(true);
  const [isCashedOutListOpen, setIsCashedOutListOpen] = useState(true);
  const [cashOutPlayer, setCashOutPlayer] = useState<Player | null>(null);
  const [chipCounts, setChipCounts] = useState<Record<string, string>>({});
  const [cashedOutActionPlayer, setCashedOutActionPlayer] = useState<Player | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [isRebuyHistoryOpen, setIsRebuyHistoryOpen] = useState(false);
  const [isAddPlayerDialogOpen, setIsAddPlayerDialogOpen] = useState(false);
  const [isLeaveConfirmationOpen, setIsLeaveConfirmationOpen] = useState(false);
  const [isRemovePlayerDialogOpen, setIsRemovePlayerDialogOpen] = useState(false);
  const [playerToRemove, setPlayerToRemove] = useState<Player | null>(null);
  const [newPlayerName, setNewPlayerName] = useState('');
  const [selectedPastPlayerId, setSelectedPastPlayerId] = useState<string>('');

  const getInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };

  const addRebuy = () => {
    const amount = parseFloat(rebuyAmount);
    const player = game.players.find(p => p.id === selectedPlayerId);
    
    if (amount > 0 && player) {
      const rebuyTransaction: RebuyTransaction = {
        id: Date.now().toString(),
        playerId: selectedPlayerId,
        playerName: player.name,
        amount: amount,
        timestamp: new Date().toLocaleTimeString('en-US', { 
          hour: '2-digit', 
          minute: '2-digit',
          hour12: false 
        })
      };

      const updatedGame = {
        ...game,
        players: game.players.map(p =>
          p.id === selectedPlayerId
            ? { ...p, rebuys: p.rebuys + amount }
            : p
        ),
        rebuyHistory: [...game.rebuyHistory, rebuyTransaction]
      };
      
      onUpdateGame(updatedGame);
      setSelectedPlayerId('');
      setRebuyAmount(game.defaultRebuyAmount.toString());
      setIsRebuyDialogOpen(false);
    }
  };

  const removeRebuy = (rebuyId: string) => {
    const rebuyToRemove = game.rebuyHistory.find(r => r.id === rebuyId);
    
    if (rebuyToRemove) {
      const updatedGame = {
        ...game,
        players: game.players.map(p =>
          p.id === rebuyToRemove.playerId
            ? { ...p, rebuys: p.rebuys - rebuyToRemove.amount }
            : p
        ),
        rebuyHistory: game.rebuyHistory.filter(r => r.id !== rebuyId)
      };
      
      onUpdateGame(updatedGame);
    }
  };

  const addNewPlayer = () => {
    let playerToAdd: Player | null = null;

    // Check if a past player is selected
    if (selectedPastPlayerId) {
      const availablePastPlayers = getAvailablePastPlayers(game.players);
      const selectedPastPlayer = availablePastPlayers.find(p => p.id === selectedPastPlayerId);
      if (selectedPastPlayer) {
        playerToAdd = {
          id: selectedPastPlayer.id,
          name: selectedPastPlayer.name,
          buyIn: game.buyInAmount, // Full buy-in amount goes to pot
          rebuys: 0,
          cashOut: 0
        };
      }
    }
    // Check if a new player name is entered
    else if (newPlayerName.trim()) {
      playerToAdd = {
        id: Date.now().toString(),
        name: newPlayerName.trim(),
        buyIn: game.buyInAmount, // Full buy-in amount goes to pot
        rebuys: 0,
        cashOut: 0
      };
    }

    if (playerToAdd) {
      const updatedGame = {
        ...game,
        players: [...game.players, playerToAdd]
      };
      
      onUpdateGame(updatedGame);
      // Reset form
      setNewPlayerName('');
      setSelectedPastPlayerId('');
      setIsAddPlayerDialogOpen(false);
    }
  };

  const removePlayer = (player: Player) => {
    setPlayerToRemove(player);
    setIsRemovePlayerDialogOpen(true);
  };

  const confirmRemovePlayer = () => {
    if (playerToRemove) {
      // Remove the player from the game
      const updatedGame = {
        ...game,
        players: game.players.filter(p => p.id !== playerToRemove.id),
        // Also remove any rebuy transactions for this player
        rebuyHistory: game.rebuyHistory.filter(r => r.playerId !== playerToRemove.id)
      };
      
      onUpdateGame(updatedGame);
      setPlayerToRemove(null);
      setIsRemovePlayerDialogOpen(false);
    }
  };

  const getTotalInvested = (player: Player) => {
    return player.buyIn + player.rebuys;
  };

  const getTotalPot = () => {
    return game.players.reduce((sum, player) => sum + (player.buyIn + player.rebuys), 0);
  };

  const getTotalHostFees = () => {
    return game.hostFee * game.players.length;
  };

  const getTotalBoardAmount = () => {
    return game.players.reduce((total, player) => {
      return total + player.buyIn + player.rebuys;
    }, 0);
  };

  const activePlayers = game.players.filter((p) => !p.cashedOut);
  const cashedOutPlayers = game.players.filter((p) => p.cashedOut);
  const getTotalCashedOut = () => cashedOutPlayers.reduce((sum, p) => sum + (p.cashOut || 0), 0);
  const getRebuyCount = (playerId: string) =>
    game.rebuyHistory.filter((r) => r.playerId === playerId).length;
  const totalBuyIns = getTotalBoardAmount();
  const totalCashedOut = getTotalCashedOut();
  const extraChips = totalCashedOut - totalBuyIns;
  const formatChipAmt = (n: number) => Math.abs(n).toLocaleString();

  const openRebuyFor = (playerId: string) => {
    setSelectedPlayerId(playerId);
    setRebuyAmount(game.defaultRebuyAmount.toString());
    setIsRebuyDialogOpen(true);
  };

  const openCashOutDialog = (player: Player) => {
    const saved = player.cashOutChips;
    setChipCounts(
      saved
        ? Object.fromEntries(CHIPS.map(({ value }) => [value, saved[value] ? saved[value].toString() : '']))
        : chipsFromAmount(player.cashedOut ? player.cashOut : 0)
    );
    setCashOutPlayer(player);
  };

  const confirmCashOut = () => {
    if (!cashOutPlayer) return;
    const chips: Record<string, number> = {};
    CHIPS.forEach(({ value }) => {
      const count = parseInt(chipCounts[value], 10) || 0;
      if (count > 0) chips[value] = count;
    });

    onUpdateGame({
      ...game,
      players: game.players.map((p) =>
        p.id === cashOutPlayer.id
          ? {
              ...p,
              cashOut: chipTotal(chipCounts),
              cashOutChips: chips,
              cashedOut: true,
              cashedOutAt: p.cashedOutAt || new Date().toISOString(),
            }
          : p
      ),
    });
    setCashOutPlayer(null);
  };

  const undoCashOut = (player: Player) => {
    onUpdateGame({
      ...game,
      players: game.players.map((p) =>
        p.id === player.id
          ? { ...p, cashOut: 0, cashOutChips: undefined, cashedOut: false, cashedOutAt: undefined }
          : p
      ),
    });
    setCashedOutActionPlayer(null);
  };

  const handleSave = async () => {
    setSaveStatus('saving');
    const ok = await onSave();
    setSaveStatus(ok ? 'saved' : 'error');
    setTimeout(() => setSaveStatus('idle'), 2000);
  };

  const resetAddPlayerForm = () => {
    setNewPlayerName('');
    setSelectedPastPlayerId('');
  };

  // Calculate header and bottom heights for proper spacing
  useEffect(() => {
    const updateSpacing = () => {
      const header = document.getElementById('header') as HTMLElement;
      const bottomButton = document.getElementById('bottom-button') as HTMLElement;
      
      if (header) {
        const headerHeight = header.offsetHeight;
        document.documentElement.style.setProperty('--header-height', `${headerHeight}px`);
      }
      
      if (bottomButton) {
        const bottomHeight = bottomButton.offsetHeight;
        document.documentElement.style.setProperty('--bottom-height', `${bottomHeight}px`);
      }
    };

    updateSpacing();
    window.addEventListener('resize', updateSpacing);
    
    return () => window.removeEventListener('resize', updateSpacing);
  }, []);

  return (
    <div className="h-screen flex flex-col">
      {/* Header - Fixed to screen top */}
      <div className="app-top-bar" id="header">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setIsLeaveConfirmationOpen(true)}
            className="btn-back"
            aria-label="Go back"
          >
            <ArrowLeft />
          </button>
          <div className="flex-1">
            <h1 className="text-lg font-medium">Game in Progress</h1>
          </div>
          <button
            onClick={handleSave}
            disabled={saveStatus === 'saving'}
            className={`btn-save ${saveStatus === 'saved' ? 'is-saved' : ''} ${saveStatus === 'error' ? 'is-error' : ''}`}
            aria-label="Save game"
          >
            {saveStatus === 'saving' ? (
              <Loader2 className="spin" />
            ) : saveStatus === 'saved' ? (
              <Check />
            ) : (
              <Save />
            )}
            <span>
              {saveStatus === 'saving' ? 'Saving' : saveStatus === 'saved' ? 'Saved' : saveStatus === 'error' ? 'Retry' : 'Save'}
            </span>
          </button>
        </div>
      </div>

      {/* Scrollable Content Area */}
      <div className="flex-1 overflow-y-auto" style={{ paddingTop: 'var(--header-height, 80px)', paddingBottom: 'var(--bottom-height, 80px)' }}>
        <div className="p-6 space-y-4">
          {/* Total Stakes */}
          <Card className="p-4 border border-border/50 rounded-xl bg-muted/20">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <DollarSign className="w-4 h-4 text-muted-foreground" />
                <div>
                  <p className="text-sm font-medium">Total Stakes</p>
                  <p className="text-xs text-muted-foreground">All buy-ins and rebuys</p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-2xl font-bold text-foreground">${getTotalBoardAmount()}</p>
                <p className="text-xs text-muted-foreground">
                  {game.players.length} player{game.players.length !== 1 ? 's' : ''}
                </p>
              </div>
            </div>
          </Card>

          {/* Add New Player and Rebuy Buttons */}
          <div className="flex gap-3">
            <Dialog 
              open={isAddPlayerDialogOpen} 
              onOpenChange={(open) => {
                setIsAddPlayerDialogOpen(open);
                if (!open) {
                  resetAddPlayerForm();
                }
              }}
            >
              <DialogTrigger asChild>
                <Button 
                  className="flex-1 h-12 text-base rounded-xl"
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Add Player
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-sm rounded-xl" aria-describedby="add-player-description">
                <DialogHeader>
                  <DialogTitle>Add Player</DialogTitle>
                  <p id="add-player-description" className="sr-only">
                    Add a new player to the game or select from past players
                  </p>
                </DialogHeader>
                <div className="space-y-4">
                  {/* Option 1: Add New Player */}
                  <div className="space-y-2">
                    <Label className="text-sm font-medium">Add New Player</Label>
                    <Input
                      placeholder="Enter new player name"
                      value={newPlayerName}
                      onChange={(e) => {
                        setNewPlayerName(e.target.value);
                        // Clear past player selection when typing new name
                        if (e.target.value.trim()) {
                          setSelectedPastPlayerId('');
                        }
                      }}
                      onKeyPress={(e) => e.key === 'Enter' && addNewPlayer()}
                      className="rounded-lg"
                    />
                  </div>

                  {/* Divider */}
                  <div className="relative">
                    <div className="absolute inset-0 flex items-center">
                      <span className="w-full border-t border-border/50" />
                    </div>
                    <div className="relative flex justify-center text-xs uppercase">
                      <span className="bg-background px-2 text-muted-foreground">Or</span>
                    </div>
                  </div>

                  {/* Option 2: Select from Past Players */}
                  <div className="space-y-2">
                    <Label className="text-sm font-medium">Add from Past Games</Label>
                    <Select 
                      value={selectedPastPlayerId} 
                      onValueChange={(value) => {
                        setSelectedPastPlayerId(value);
                        // Clear new player name when selecting past player
                        if (value) {
                          setNewPlayerName('');
                        }
                      }}
                    >
                      <SelectTrigger className="rounded-lg">
                        <SelectValue placeholder="Select a player from past games" />
                      </SelectTrigger>
                      <SelectContent>
                        {getAvailablePastPlayers(game.players).map((player) => (
                          <SelectItem key={player.id} value={player.id}>
                            <div className="flex items-center gap-2">
                              <Avatar className="w-6 h-6">
                                <AvatarFallback className="bg-primary/10 text-primary text-xs">
                                  {getInitials(player.name)}
                                </AvatarFallback>
                              </Avatar>
                              <span>{player.name}</span>
                            </div>
                          </SelectItem>
                        ))}
                        {getAvailablePastPlayers(game.players).length === 0 && (
                          <div className="px-2 py-1.5 text-sm text-muted-foreground">
                            No past players available
                          </div>
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                  
                  <div className="space-y-2">
                    <Label className="text-sm font-medium">Payment Breakdown</Label>
                    <div className="p-3 bg-muted/50 rounded-lg">
                      <div className="flex justify-between items-center">
                        <div>
                          <p className="text-sm font-medium">${game.buyInAmount + game.hostFee}</p>
                          <p className="text-xs text-muted-foreground">Total amount to pay</p>
                        </div>
                        <div className="text-right text-xs text-muted-foreground">
                          <p>To pot: ${game.buyInAmount}</p>
                          <p>Snack Fund: ${game.hostFee}</p>
                        </div>
                      </div>
                    </div>
                  </div>
                  
                  <Button
                    onClick={addNewPlayer}
                    disabled={!newPlayerName.trim() && !selectedPastPlayerId}
                    className="w-full rounded-lg"
                  >
                    Add Player
                  </Button>
                </div>
              </DialogContent>
            </Dialog>

                         {/* Add Rebuy Button */}
             <Dialog open={isRebuyDialogOpen} onOpenChange={setIsRebuyDialogOpen}>
               <DialogTrigger asChild>
                 <Button 
                   className="flex-1 h-12 text-base rounded-xl"
                 >
                   <Plus className="w-4 h-4 mr-2" />
                   Rebuy
                 </Button>
               </DialogTrigger>
              <DialogContent className="max-w-sm rounded-xl" aria-describedby="add-rebuy-description">
                <DialogHeader>
                  <DialogTitle>Add Rebuy</DialogTitle>
                  <p id="add-rebuy-description" className="sr-only">
                    Add a rebuy for the selected player
                  </p>
                </DialogHeader>
                <div className="space-y-4">
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Select Player</label>
                    <Select value={selectedPlayerId} onValueChange={setSelectedPlayerId}>
                      <SelectTrigger className="rounded-lg">
                        <SelectValue placeholder="Choose player" />
                      </SelectTrigger>
                      <SelectContent>
                        {activePlayers.map((player) => (
                          <SelectItem key={player.id} value={player.id}>
                            <div className="flex items-center gap-2">
                              <Avatar className="w-5 h-5">
                                <AvatarFallback className="bg-primary/10 text-primary text-xs">
                                  {getInitials(player.name)}
                                </AvatarFallback>
                              </Avatar>
                              {player.name}
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Amount</label>
                    <Input
                      type="number"
                      placeholder="50"
                      value={rebuyAmount}
                      onChange={(e) => setRebuyAmount(e.target.value)}
                      className="rounded-lg"
                    />
                  </div>
                  
                  <Button
                    onClick={addRebuy}
                    disabled={!selectedPlayerId || !rebuyAmount || parseFloat(rebuyAmount) <= 0}
                    className="w-full rounded-lg"
                  >
                    Add Rebuy
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>

          {/* Chip totals */}
          <div className="chips-summary-bar">
            <div className="chips-summary-cell">
              <span className="chips-summary-label">Buy-ins</span>
              <span className="chips-summary-value">{formatChipAmt(totalBuyIns)}</span>
            </div>
            <div className="chips-summary-divider" />
            <div className="chips-summary-cell">
              <span className="chips-summary-label">Cashed out</span>
              <span className="chips-summary-value">{formatChipAmt(totalCashedOut)}</span>
            </div>
            <div className="chips-summary-divider" />
            <div className={`chips-summary-cell ${extraChips !== 0 ? 'has-extra' : ''}`}>
              <span className="chips-summary-label">Extra chips</span>
              <span className="chips-summary-value">
                {extraChips !== 0 && <AlertTriangle className="chips-warn-icon" />}
                {extraChips > 0 ? formatChipAmt(extraChips) : extraChips < 0 ? `−${formatChipAmt(extraChips)}` : '0'}
              </span>
            </div>
          </div>

          {/* Active Players */}
          <Collapsible open={isActiveListOpen} onOpenChange={setIsActiveListOpen}>
            <CollapsibleTrigger asChild>
              <Card className="section-header section-active">
                <div className="section-icon"><Users /></div>
                <div className="flex-1">
                  <h3 className="text-sm font-medium">Active Players ({activePlayers.length})</h3>
                  <p className="text-xs text-muted-foreground">
                    On table: ${Math.max(0, totalBuyIns - totalCashedOut)}
                  </p>
                </div>
                {isActiveListOpen ? (
                  <ChevronDown className="w-4 h-4 text-muted-foreground" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-muted-foreground" />
                )}
              </Card>
            </CollapsibleTrigger>

            <CollapsibleContent>
              <div className="player-grid">
                {activePlayers.length === 0 && (
                  <p className="text-xs text-muted-foreground">Everyone has cashed out.</p>
                )}
                {activePlayers.map((player) => {
                  const rebuyCount = getRebuyCount(player.id);
                  return (
                    <Card key={player.id} className="player-tile">
                      <div className="player-tile-head">
                        <Avatar className="w-7 h-7">
                          <AvatarFallback className="bg-primary/10 text-primary text-xs">
                            {getInitials(player.name)}
                          </AvatarFallback>
                        </Avatar>
                        <span className="player-tile-name">{player.name}</span>
                        {game.players.length > 2 && player.id !== game.hostId && (
                          <button
                            onClick={() => removePlayer(player)}
                            className="player-tile-remove"
                            aria-label={`Remove ${player.name}`}
                          >
                            <Trash2 />
                          </button>
                        )}
                      </div>
                      <p className="player-tile-meta">
                        ${getTotalInvested(player)} in
                        {rebuyCount > 0 && (
                          <span className="player-tile-reload"> · {rebuyCount} rebuy{rebuyCount !== 1 ? 's' : ''}</span>
                        )}
                        {player.id === game.hostId && ' · Host'}
                        {player.id === game.coHostId && ' · Co-host'}
                      </p>
                      <div className="player-tile-actions">
                        <button className="tile-btn tile-btn-rebuy" onClick={() => openRebuyFor(player.id)}>
                          + Rebuy
                        </button>
                        <button className="tile-btn tile-btn-cashout" onClick={() => openCashOutDialog(player)}>
                          Cash Out
                        </button>
                      </div>
                    </Card>
                  );
                })}
              </div>
            </CollapsibleContent>
          </Collapsible>

          {/* Cashed Out Players */}
          {cashedOutPlayers.length > 0 && (
            <Collapsible open={isCashedOutListOpen} onOpenChange={setIsCashedOutListOpen}>
              <CollapsibleTrigger asChild>
                <Card className="section-header section-cashed">
                  <div className="section-icon"><CheckCheck /></div>
                  <div className="flex-1">
                    <h3 className="text-sm font-medium">Cashed Out ({cashedOutPlayers.length})</h3>
                    <p className="text-xs text-muted-foreground">Total: ${getTotalCashedOut()}</p>
                  </div>
                  {isCashedOutListOpen ? (
                    <ChevronDown className="w-4 h-4 text-muted-foreground" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-muted-foreground" />
                  )}
                </Card>
              </CollapsibleTrigger>

              <CollapsibleContent>
                <div className="player-grid">
                  {cashedOutPlayers.map((player) => {
                    const net = (player.cashOut || 0) - getTotalInvested(player);
                    return (
                      <Card
                        key={player.id}
                        className="player-tile player-tile-cashed"
                        onClick={() => setCashedOutActionPlayer(player)}
                      >
                        <div className="player-tile-head">
                          <Avatar className="w-7 h-7">
                            <AvatarFallback className="bg-primary/10 text-primary text-xs">
                              {getInitials(player.name)}
                            </AvatarFallback>
                          </Avatar>
                          <span className="player-tile-name">{player.name}</span>
                        </div>
                        <p className="player-tile-meta">
                          ${getTotalInvested(player)} in · ${player.cashOut} out
                        </p>
                        <div className="player-tile-pnl">
                          <span className="text-xs text-muted-foreground">P&amp;L</span>
                          <span className={net > 0 ? 'pnl-pos' : net < 0 ? 'pnl-neg' : 'pnl-zero'}>
                            {net > 0 ? '+' : net < 0 ? '-' : ''}${Math.abs(net)}
                          </span>
                        </div>
                        <p className="player-tile-hint">Tap to edit or undo</p>
                      </Card>
                    );
                  })}
                </div>
              </CollapsibleContent>
            </Collapsible>
          )}

          {/* Rebuy History - Collapsible */}
          {game.rebuyHistory.length > 0 && (
            <Collapsible open={isRebuyHistoryOpen} onOpenChange={setIsRebuyHistoryOpen}>
              <CollapsibleTrigger asChild>
                <Card className="p-4 border border-border/50 rounded-xl hover:bg-muted/20 cursor-pointer transition-colors">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <Clock className="w-5 h-5 text-muted-foreground" />
                      <div>
                        <h3 className="text-sm font-medium">Rebuy History</h3>
                        <p className="text-xs text-muted-foreground">
                          {game.rebuyHistory.length} rebuy{game.rebuyHistory.length !== 1 ? 's' : ''} • Total: ${game.rebuyHistory.reduce((sum, rebuy) => sum + rebuy.amount, 0)}
                        </p>
                      </div>
                    </div>
                    {isRebuyHistoryOpen ? (
                      <ChevronDown className="w-4 h-4 text-muted-foreground" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-muted-foreground" />
                    )}
                  </div>
                </Card>
              </CollapsibleTrigger>
              
              <CollapsibleContent>
                <div className="space-y-2 mt-3">
                  {game.rebuyHistory.slice().reverse().map((rebuy) => (
                    <Card key={rebuy.id} className="p-3 border border-border/30 rounded-lg">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <User className="w-3 h-3 text-muted-foreground" />
                          <span className="text-sm font-medium">{rebuy.playerName}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-green-600">
                            +${rebuy.amount}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {rebuy.timestamp}
                          </span>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => removeRebuy(rebuy.id)}
                            className="p-1 h-6 w-6 text-red-500 hover:text-red-700 hover:bg-red-5"
                          >
                            <Trash2 className="w-3 h-3" />
                          </Button>
                        </div>
                      </div>
                    </Card>
                  ))}
                </div>
              </CollapsibleContent>
            </Collapsible>
          )}
        </div>
      </div>

      {/* Bottom Action - Fixed to screen bottom */}
      <div className="app-bottom-bar" id="bottom-button">
        <Button
          onClick={onEndGame}
          className="btn-cta bg-green-600 hover:bg-green-700"
        >
          End Game & Cash Out
        </Button>
      </div>

      {/* Leave Game Confirmation Dialog */}
      <Dialog open={isLeaveConfirmationOpen} onOpenChange={setIsLeaveConfirmationOpen}>
        <DialogContent className="max-w-sm rounded-xl" aria-describedby="leave-game-description">
          <DialogHeader>
            <DialogTitle>Leave Game?</DialogTitle>
            <p id="leave-game-description" className="sr-only">
              Confirm whether to leave the game and save progress
            </p>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Your game progress will be automatically saved. You can resume this game anytime from the home screen.
            </p>
            <div className="p-3 bg-blue-50/50 rounded-lg">
              <div className="text-sm">
                <p className="font-medium text-blue-900">Current Game Status:</p>
                <p className="text-blue-700">{game.players.length} players • ${game.players.reduce((sum, p) => sum + p.buyIn + p.rebuys, 0)} total stakes</p>
              </div>
            </div>
          </div>
          <DialogFooter className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => setIsLeaveConfirmationOpen(false)}
              className="flex-1"
            >
              Continue Game
            </Button>
            <Button
              onClick={() => {
                setIsLeaveConfirmationOpen(false);
                onSaveAndLeave();
              }}
              className="flex-1"
            >
              Save & Leave
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Chip Count Cash Out Dialog */}
      <Dialog open={!!cashOutPlayer} onOpenChange={(open) => !open && setCashOutPlayer(null)}>
        <DialogContent className="max-w-sm rounded-xl" aria-describedby="chip-cashout-description">
          <DialogHeader>
            <DialogTitle>Cash Out — {cashOutPlayer?.name}</DialogTitle>
            <p id="chip-cashout-description" className="text-sm text-muted-foreground">
              Enter chip counts and confirm the total.
            </p>
          </DialogHeader>
          <div className="chip-grid">
            {CHIPS.map(({ value, className }) => (
              <label key={value} className={`chip-row ${className}`}>
                <span className="chip-value">{value}</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  placeholder="0"
                  value={chipCounts[value] ?? ''}
                  onChange={(e) => setChipCounts((prev) => ({ ...prev, [value]: e.target.value }))}
                  className="chip-input"
                  aria-label={`${value} chips`}
                />
              </label>
            ))}
          </div>
          {cashOutPlayer && (
            <div className="chip-summary">
              <p className="chip-total">
                Cash-out total: <span>${chipTotal(chipCounts)}</span>
              </p>
              <p className="text-xs text-muted-foreground">
                Bought in ${getTotalInvested(cashOutPlayer)} · P&amp;L{' '}
                {chipTotal(chipCounts) - getTotalInvested(cashOutPlayer) >= 0 ? '+' : '-'}$
                {Math.abs(chipTotal(chipCounts) - getTotalInvested(cashOutPlayer))}
              </p>
            </div>
          )}
          <Button onClick={confirmCashOut} className="w-full h-12 rounded-xl">
            Confirm Cash Out
          </Button>
          <Button variant="ghost" onClick={() => setCashOutPlayer(null)} className="w-full rounded-xl">
            Cancel
          </Button>
        </DialogContent>
      </Dialog>

      {/* Cashed Out Player Actions */}
      <Dialog
        open={!!cashedOutActionPlayer}
        onOpenChange={(open) => !open && setCashedOutActionPlayer(null)}
      >
        <DialogContent className="max-w-sm rounded-xl" aria-describedby="cashed-out-actions-description">
          <DialogHeader>
            <DialogTitle>{cashedOutActionPlayer?.name}</DialogTitle>
            <p id="cashed-out-actions-description" className="text-sm text-muted-foreground">
              Cashed out ${cashedOutActionPlayer?.cashOut ?? 0}
            </p>
          </DialogHeader>
          <div className="space-y-2">
            <Button
              onClick={() => {
                const player = cashedOutActionPlayer;
                setCashedOutActionPlayer(null);
                if (player) openCashOutDialog(player);
              }}
              className="w-full rounded-xl"
            >
              <Pencil className="w-4 h-4 mr-2" />
              Edit Cash-out
            </Button>
            <Button
              variant="outline"
              onClick={() => cashedOutActionPlayer && undoCashOut(cashedOutActionPlayer)}
              className="w-full rounded-xl"
            >
              <Undo2 className="w-4 h-4 mr-2" />
              Return to Game
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Remove Player Confirmation Dialog */}
      <Dialog open={isRemovePlayerDialogOpen} onOpenChange={setIsRemovePlayerDialogOpen}>
        <DialogContent className="max-w-sm rounded-xl max-h-[80vh] overflow-y-auto" aria-describedby="remove-player-description">
          <DialogHeader>
            <DialogTitle>Remove Player</DialogTitle>
            <p id="remove-player-description" className="sr-only">
              Confirm removal of the selected player from the game
            </p>
          </DialogHeader>
          <div className="space-y-4">
            {playerToRemove && (
              <>
                <div className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg">
                  <Avatar className="w-8 h-8">
                    <AvatarFallback className="bg-primary/10 text-primary text-xs">
                      {getInitials(playerToRemove.name)}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <p className="text-sm font-medium">{playerToRemove.name}</p>
                    <p className="text-xs text-muted-foreground">
                      Total invested: ${getTotalInvested(playerToRemove)}
                    </p>
                  </div>
                </div>
                
                <div className="p-3 bg-red-50/50 rounded-lg">
                  <p className="text-sm text-red-700">
                    <strong>Warning:</strong> This will permanently remove {playerToRemove.name} from the game and delete all their rebuy history. This action cannot be undone.
                  </p>
                </div>
              </>
            )}
          </div>
          <div className="mt-6 pt-4 border-t border-border/30">
            <Button
              onClick={confirmRemovePlayer}
              className="w-full h-10 !bg-red-600 hover:!bg-red-700 text-white font-medium border-red-600"
            >
              Remove Player
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}